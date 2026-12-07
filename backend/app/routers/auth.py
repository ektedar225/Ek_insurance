from datetime import date, datetime
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import CustomerProfile, User
from app.schemas import (
    AuthResponse,
    FirebaseAuthRequest,
    FirebaseRegisterRequest,
    LoginRequest,
    RegisterRequest,
    UserSummary,
)
from app.security import (
    EMAIL_REGEX,
    MOBILE_REGEX,
    PAN_REGEX,
    PIN_REGEX,
    create_access_token,
    encrypt_pan,
    get_current_user,
    hash_password,
    mask_pan,
    validate_password_strength,
    verify_password,
)
from app.services.agent_service import log_audit
from app.services.firebase_auth import verify_firebase_id_token

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _to_user_summary(user: User) -> UserSummary:
    p = user.profile
    return UserSummary(
        id=user.id,
        role=user.role,
        email=user.email,
        mobile=user.mobile,
        full_name=p.full_name if p else user.email,
        pan_masked=p.pan_masked if p else None,
        pin_code=p.pin_code if p else None,
        city=p.city if p else None,
        dob=p.dob if p else None,
        kyc_status=p.kyc_status if p else None,
        otp_verified=p.otp_verified if p else None,
    )


@router.get("/firebase-status")
def firebase_status():
    settings = get_settings()
    return {
        "firebase_enabled": bool(settings.firebase_project_id.strip()),
        "project_id": settings.firebase_project_id.strip() or None,
    }


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    if not payload.terms_accepted or not payload.kyc_consent:
        raise HTTPException(status_code=400, detail="Terms & Privacy and KYC consent are required.")
    if payload.password != payload.confirm_password:
        raise HTTPException(status_code=400, detail="Password and Confirm Password do not match.")
    pw_err = validate_password_strength(payload.password)
    if pw_err:
        raise HTTPException(status_code=400, detail=pw_err)

    pan_clean = payload.pan.strip().upper()
    if not PAN_REGEX.match(pan_clean):
        raise HTTPException(status_code=400, detail="PAN must be 10 characters: 5 letters, 4 digits, 1 letter (e.g. ABCDE1234F).")
    if not PIN_REGEX.match(payload.pin_code.strip()):
        raise HTTPException(status_code=400, detail="PIN code must be a valid 6-digit Indian postal code.")
    if not EMAIL_REGEX.match(payload.email.strip().lower()):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    mobile_clean = payload.mobile.strip().replace(" ", "")
    if not MOBILE_REGEX.match(mobile_clean):
        raise HTTPException(status_code=400, detail="Please enter a valid 10-digit Indian mobile number.")
    if not mobile_clean.startswith("+91"):
        mobile_clean = f"+91{mobile_clean}"

    today = date.today()
    age = today.year - payload.dob.year - ((today.month, today.day) < (payload.dob.month, payload.dob.day))
    if age < 18:
        raise HTTPException(status_code=400, detail="Applicant must be at least 18 years old to register.")

    email_lower = payload.email.strip().lower()
    if db.query(User).filter(User.email == email_lower).first():
        raise HTTPException(status_code=409, detail="An account with this email address already exists.")
    if db.query(User).filter(User.mobile == mobile_clean).first():
        raise HTTPException(status_code=409, detail="An account with this mobile number already exists.")

    # Public registration always creates a Customer (never staff)
    user = User(
        role="customer",
        email=email_lower,
        mobile=mobile_clean,
        password_hash=hash_password(payload.password),
        status="active",
    )
    db.add(user)
    db.flush()

    profile = CustomerProfile(
        user_id=user.id,
        full_name=payload.full_name.strip(),
        dob=payload.dob,
        pan_encrypted=encrypt_pan(pan_clean),
        pan_masked=mask_pan(pan_clean),
        pin_code=payload.pin_code.strip(),
        city=(payload.city or "Pune").strip(),
        kyc_status="Verified",
        otp_verified=bool(payload.otp_code),
        renewal_reminders_opt_in=payload.renewal_reminders_opt_in,
        consent_at=datetime.utcnow(),
    )
    db.add(profile)
    db.commit()
    db.refresh(user)

    log_audit(db, user.id, user.email, "CUSTOMER_REGISTERED", "User", str(user.id), f"KYC Verified; PAN {profile.pan_masked}")

    token = create_access_token(user)
    return AuthResponse(access_token=token, user=_to_user_summary(user))


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    ident = payload.identifier.strip()
    ident_lower = ident.lower()
    mobile_norm = ident.replace(" ", "")
    if mobile_norm.isdigit() and len(mobile_norm) == 10:
        mobile_norm = f"+91{mobile_norm}"

    user = db.query(User).filter((User.email == ident_lower) | (User.mobile == mobile_norm)).first()
    if not user or not verify_password(payload.password, user.password_hash):
        # Never reveal which field was wrong (SS-A3)
        raise HTTPException(status_code=401, detail="Invalid credentials. Please check your email/mobile and password.")
    if user.status != "active":
        raise HTTPException(status_code=403, detail="This account is currently deactivated. Contact an Administrator.")

    token = create_access_token(user)
    return AuthResponse(access_token=token, user=_to_user_summary(user))


@router.post("/firebase", response_model=AuthResponse)
async def firebase_login(payload: FirebaseAuthRequest, db: Session = Depends(get_db)):
    decoded = await verify_firebase_id_token(payload.id_token)
    email = decoded["email"].strip().lower()
    name = (decoded.get("name") or email.split("@")[0]).strip()
    firebase_uid = decoded["sub"]

    user = db.query(User).filter(User.email == email).first()

    if payload.portal == "admin":
        if not user or user.role != "admin":
            raise HTTPException(
                status_code=403,
                detail="Firebase account is not authorized as an SecureShield Admin.",
            )
    elif payload.portal == "claims_staff":
        if not user or user.role not in ("claims_officer", "senior_claims_manager", "underwriter", "admin"):
            raise HTTPException(
                status_code=403,
                detail="Firebase account is not authorized for the Claims Staff Portal.",
            )
    else:
        # Customer portal auto-provisions a synthetic customer profile on first Firebase sign-in
        if not user:
            placeholder_mobile = f"+9199{abs(hash(firebase_uid)) % 100000000:08d}"
            user = User(
                role="customer",
                email=email,
                mobile=placeholder_mobile,
                password_hash=hash_password(firebase_uid + "_fb_sso"),
                status="active",
            )
            db.add(user)
            db.flush()
            db.add(
                CustomerProfile(
                    user_id=user.id,
                    full_name=name,
                    dob=date(1992, 1, 1),
                    pan_encrypted=encrypt_pan("ABCDE0000F"),
                    pan_masked="ABCDE****F",
                    pin_code="411013",
                    city="Pune",
                    kyc_status="Pending",
                    otp_verified=False,
                    consent_at=datetime.utcnow(),
                )
            )
            db.commit()
            db.refresh(user)

    if user.status != "active":
        raise HTTPException(status_code=403, detail="Account is deactivated.")

    log_audit(db, user.id, user.email, "FIREBASE_LOGIN", "User", str(user.id), f"Signed in via Firebase ({payload.portal})")
    token = create_access_token(user)
    return AuthResponse(access_token=token, user=_to_user_summary(user))


@router.post("/firebase-register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def firebase_register(payload: FirebaseRegisterRequest, db: Session = Depends(get_db)):
    decoded = await verify_firebase_id_token(payload.id_token)
    email_lower = decoded["email"].strip().lower()
    firebase_uid = decoded["sub"]

    if not payload.terms_accepted or not payload.kyc_consent:
        raise HTTPException(status_code=400, detail="Terms & Privacy and KYC consent are required.")

    pan_clean = payload.pan.strip().upper()
    if not PAN_REGEX.match(pan_clean):
        raise HTTPException(status_code=400, detail="PAN must be 10 characters: 5 letters, 4 digits, 1 letter (e.g. ABCDE1234F).")
    if not PIN_REGEX.match(payload.pin_code.strip()):
        raise HTTPException(status_code=400, detail="PIN code must be a valid 6-digit Indian postal code.")

    mobile_clean = payload.mobile.strip().replace(" ", "")
    if not MOBILE_REGEX.match(mobile_clean):
        raise HTTPException(status_code=400, detail="Please enter a valid 10-digit Indian mobile number.")
    if not mobile_clean.startswith("+91"):
        mobile_clean = f"+91{mobile_clean}"

    today = date.today()
    age = today.year - payload.dob.year - ((today.month, today.day) < (payload.dob.month, payload.dob.day))
    if age < 18:
        raise HTTPException(status_code=400, detail="Applicant must be at least 18 years old to register.")

    if db.query(User).filter(User.email == email_lower).first():
        raise HTTPException(status_code=409, detail="An account with this email address already exists.")
    if db.query(User).filter(User.mobile == mobile_clean).first():
        raise HTTPException(status_code=409, detail="An account with this mobile number already exists.")

    user = User(
        role="customer",
        email=email_lower,
        mobile=mobile_clean,
        password_hash=hash_password(firebase_uid + "_firebase"),
        status="active",
    )
    db.add(user)
    db.flush()

    profile = CustomerProfile(
        user_id=user.id,
        full_name=payload.full_name.strip(),
        dob=payload.dob,
        pan_encrypted=encrypt_pan(pan_clean),
        pan_masked=mask_pan(pan_clean),
        pin_code=payload.pin_code.strip(),
        city=(payload.city or "Pune").strip(),
        kyc_status="Verified",
        otp_verified=payload.otp_verified,
        renewal_reminders_opt_in=payload.renewal_reminders_opt_in,
        consent_at=datetime.utcnow(),
    )
    db.add(profile)
    db.commit()
    db.refresh(user)

    log_audit(db, user.id, user.email, "CUSTOMER_FIREBASE_REGISTERED", "User", str(user.id), f"KYC Verified; PAN {profile.pan_masked}")
    token = create_access_token(user)
    return AuthResponse(access_token=token, user=_to_user_summary(user))


@router.get("/me", response_model=UserSummary)
def me(user: User = Depends(get_current_user)):
    return _to_user_summary(user)
