import logging
import uuid

import jwt
from jwt import PyJWKClient
from jwt.exceptions import PyJWKClientError
from django.conf import settings
from django.contrib.auth.models import User
from rest_framework.authentication import TokenAuthentication
from rest_framework.exceptions import AuthenticationFailed

logger = logging.getLogger(__name__)

# Supabase signs access tokens with an asymmetric key (ES256/RS256) published at
# the project's JWKS endpoint. The client caches the key set for us.
_jwks_client = None


def _get_jwks_client():
    global _jwks_client
    if _jwks_client is None:
        base = (settings.SUPABASE_URL or "").rstrip("/")
        if not base:
            return None
        _jwks_client = PyJWKClient(
            f"{base}/auth/v1/.well-known/jwks.json",
            cache_keys=True,
            timeout=10,
        )
    return _jwks_client


def _decode_token(token):
    """Verify a Supabase access token and return its claims.

    Raises AuthenticationFailed when the token cannot be trusted.
    """
    options = {"require": ["exp", "sub"], "verify_aud": False}

    # Preferred path: verify against the published asymmetric signing key.
    jwks = _get_jwks_client()
    if jwks is not None:
        try:
            signing_key = jwks.get_signing_key_from_jwt(token)
        except PyJWKClientError:
            signing_key = None
        except Exception as exc:  # network/JSON errors
            logger.error("Unable to load Supabase JWKS: %s", exc)
            signing_key = None
        if signing_key is not None:
            return jwt.decode(
                token,
                signing_key.key,
                algorithms=["ES256", "RS256"],
                options=options,
            )

    # Fallback: legacy projects sign with the shared project JWT secret.
    secret = getattr(settings, "SUPABASE_JWT_SECRET", "") or ""
    if secret:
        return jwt.decode(token, secret, algorithms=["HS256"], options=options)

    raise AuthenticationFailed("Unable to verify token signature")


class SupabaseAuthentication(TokenAuthentication):
    """Authenticate requests carrying a Supabase access token as ``Bearer``.

    The token signature is verified; anonymous/service keys (which carry no
    ``sub`` claim) are rejected, so only real user sessions are accepted.
    """

    keyword = "Bearer"

    def authenticate_credentials(self, key):
        try:
            payload = _decode_token(key)
        except jwt.ExpiredSignatureError:
            raise AuthenticationFailed("Token expired")
        except jwt.InvalidTokenError as exc:
            raise AuthenticationFailed(f"Invalid token: {exc}")
        except AuthenticationFailed:
            raise
        except Exception as exc:
            logger.error("Authentication failed: %s", exc)
            raise AuthenticationFailed("Authentication failed")

        user_id = payload.get("sub")
        if not user_id:
            raise AuthenticationFailed("Invalid token: missing subject")

        # Supabase user ids are UUIDs; reject anything else outright.
        try:
            uuid.UUID(str(user_id))
        except (ValueError, TypeError):
            raise AuthenticationFailed("Invalid token: malformed subject")

        email = payload.get("email") or ""
        user, _ = User.objects.get_or_create(
            username=str(user_id), defaults={"email": email}
        )
        # Keep the names the manager chose in their profile/account
        # settings (Supabase user_metadata) on the request user, so audit
        # rows and API responses show human names instead of emails/ids.
        metadata = payload.get("user_metadata") or {}
        display_name = (
            (metadata.get("display_name") or "").strip()
            or (metadata.get("full_name") or "").strip()
            or (metadata.get("name") or "").strip()
        )
        user.user_metadata = metadata
        user.display_name = display_name
        user.supabase_id = str(user_id)
        return (user, key)
