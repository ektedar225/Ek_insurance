from datetime import date
from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import KnowledgeDocument, User
from app.security import get_optional_user, require_roles
from app.services.agent_service import log_audit
from app.services.rag_service import extract_pdf_text, index_document

router = APIRouter(prefix="/api/knowledge", tags=["knowledge-base"])


@router.get("/documents")
def list_documents(user: Optional[User] = Depends(get_optional_user), db: Session = Depends(get_db)):
    is_staff = user is not None and user.role in ("claims_officer", "senior_claims_manager", "underwriter", "admin")
    query = db.query(KnowledgeDocument)
    if not is_staff:
        query = query.filter(KnowledgeDocument.audience == "Customer")
    docs = query.order_by(KnowledgeDocument.title, KnowledgeDocument.effective_date.desc()).all()
    return {
        "documents": [
            {
                "id": d.id,
                "title": d.title,
                "doc_type": d.doc_type,
                "product_line": d.product_line,
                "plan_id": d.plan_id,
                "plan_name": d.plan_name,
                "version": d.version,
                "effective_date": d.effective_date.isoformat(),
                "superseded_on": d.superseded_on.isoformat() if d.superseded_on else None,
                "audience": d.audience,
                "status": d.status,
                "chunk_count": len(d.chunks),
            }
            for d in docs
        ]
    }


@router.post("/documents")
async def upload_document(
    title: str = Form(...),
    doc_type: str = Form(...),
    product_line: str = Form(default="health"),
    plan_id: Optional[str] = Form(default=None),
    plan_name: Optional[str] = Form(default=None),
    version: str = Form(...),
    effective_date: date = Form(...),
    superseded_on: Optional[date] = Form(default=None),
    audience: str = Form(default="Customer"),
    content: Optional[str] = Form(default=None),
    file: Optional[UploadFile] = File(default=None),
    user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    raw_content = content or ""
    source_file = "manual_upload.md"
    if file is not None:
        raw_bytes = await file.read()
        source_file = file.filename or source_file
        if source_file.lower().endswith(".pdf"):
            raw_content = extract_pdf_text(raw_bytes)
        else:
            raw_content = raw_bytes.decode("utf-8", errors="replace")

    if not raw_content.strip():
        raise HTTPException(status_code=400, detail="Document content cannot be empty.")

    doc = KnowledgeDocument(
        title=title.strip(),
        doc_type=doc_type.strip(),
        product_line=product_line.strip(),
        plan_id=plan_id or None,
        plan_name=plan_name or None,
        version=version.strip(),
        effective_date=effective_date,
        superseded_on=superseded_on,
        audience=audience.strip(),
        source_file=source_file,
        raw_content=raw_content,
        status="Pending",
    )
    db.add(doc)
    db.flush()
    chunk_count = index_document(db, doc)
    log_audit(db, user.id, user.email, "KB_DOCUMENT_INDEXED", "KnowledgeDocument", doc.title, f"Version {doc.version}, {chunk_count} chunks")
    return {"id": doc.id, "title": doc.title, "version": doc.version, "chunk_count": chunk_count, "status": doc.status}


@router.post("/documents/{doc_id}/reindex")
def reindex_document(
    doc_id: int,
    user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    doc = db.query(KnowledgeDocument).filter(KnowledgeDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    count = index_document(db, doc)
    log_audit(db, user.id, user.email, "KB_DOCUMENT_REINDEXED", "KnowledgeDocument", doc.title, f"Re-indexed {count} chunks")
    return {"id": doc.id, "status": doc.status, "chunk_count": count}
