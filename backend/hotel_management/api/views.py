import json

from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import AllowAny

from supabase import create_client, Client
from django.conf import settings


class AuthViewSet(viewsets.ViewSet):
    """
    API endpoint for Supabase authentication.
    Handles signup, login, and OTP verification.
    """

    permission_classes = [AllowAny]

    @action(detail=False, methods=['post'], url_path='password-reset')
    def password_reset(self, request):
        """Branded admin password reset.

        Mints a real Supabase recovery link with the service-role Admin
        API, then sends it through our own EmailJS pipe so the message
        follows the same professional structure as booking mail
        (TRANSITIONS rule for emails, 2026-12-10). Always answers 200
        with the same body whether or not the account/send succeeded —
        no account enumeration, same UX as before.
        """
        import logging
        from hotel_management.bookings.services.email_service import (
            send_password_reset,
        )

        log = logging.getLogger(__name__)
        generic_ok = {
            "message": "If an account exists for that email, a reset link "
            "has been sent."
        }
        email = (request.data.get('email') or '').strip().lower()
        if not email:
            return Response(
                {"error": "Email is required"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not settings.SUPABASE_URL or not settings.SUPABASE_SERVICE_KEY:
            log.warning("Password reset: Supabase service key not configured.")
            return Response(generic_ok, status=status.HTTP_200_OK)

        redirect_to = (
            (settings.FRONTEND_BASE_URL or '').rstrip('/')
            + '/admin/reset-password'
        )
        try:
            admin = create_client(
                settings.SUPABASE_URL, settings.SUPABASE_SERVICE_KEY
            )
            res = admin.auth.admin.generate_link(
                {
                    "type": "recovery",
                    "email": email,
                    "options": {"redirect_to": redirect_to},
                }
            )
            link = (
                getattr(res, "properties", None) and res.properties.action_link
            ) or None
            if not link:
                log.warning("Password reset: no action_link for %s", email)
                return Response(generic_ok, status=status.HTTP_200_OK)
            if not send_password_reset(email, link):
                log.warning("Password reset: branded send failed for %s", email)
            return Response(generic_ok, status=status.HTTP_200_OK)
        except Exception as exc:  # never leak which emails exist
            log.warning("Password reset failed: %s", exc)
            return Response(generic_ok, status=status.HTTP_200_OK)

    def get_supabase_client(self) -> Client:
        if not settings.SUPABASE_URL or not settings.SUPABASE_KEY:
            raise Exception(
                "SUPABASE_URL or SUPABASE_KEY is not configured in environment variables."
            )

        return create_client(
            settings.SUPABASE_URL,
            settings.SUPABASE_KEY
        )

    @action(detail=False, methods=['post'])
    def signup(self, request):
        email = request.data.get('email')
        password = request.data.get('password')

        if not email or not password:
            return Response(
                {"error": "Email and password are required"},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            supabase = self.get_supabase_client()

            res = supabase.auth.sign_up({
                "email": email,
                "password": password
            })

            if not res.user:
                return Response(
                    {
                        "error": "No user returned from Supabase. Check your Supabase configuration."
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            return Response(
                {
                    "user_id": res.user.id,
                    "email": res.user.email,
                    "message": "Sign up successful. Please check your email for verification."
                },
                status=status.HTTP_201_CREATED
            )

        except Exception as e:
            return Response(
                {"error": str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )

    @action(detail=False, methods=['post'])
    def login(self, request):

        if request.data.get("_content"):
            data = json.loads(request.data.get("_content"))
            email = data.get("email")
            password = data.get("password")
        else:
            email = request.data.get("email")
            password = request.data.get("password")

        if not email or not password:
            return Response(
                {"error": "Email and password are required"},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            supabase = self.get_supabase_client()

            res = supabase.auth.sign_in_with_password({
                "email": email,
                "password": password
            })

            if not res.user or not res.session:
                return Response(
                    {"error": "Invalid login response from Supabase"},
                    status=status.HTTP_401_UNAUTHORIZED
                )

            return Response({
                "access_token": res.session.access_token,
                "refresh_token": res.session.refresh_token,
                "user": {
                    "id": res.user.id,
                    "email": res.user.email
                }
            })

        except Exception as e:
            return Response(
                {"error": str(e)},
                status=status.HTTP_401_UNAUTHORIZED
            )

    @action(detail=False, methods=['post'])
    def send_otp(self, request):
        email = request.data.get('email')

        if not email:
            return Response(
                {"error": "Email is required"},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            supabase = self.get_supabase_client()

            supabase.auth.sign_in_with_otp({
                "email": email
            })

            return Response({
                "message": "OTP sent to your email",
                "email": email
            })

        except Exception as e:
            return Response(
                {"error": str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )

    @action(detail=False, methods=['post'])
    def verify_otp(self, request):
        email = request.data.get('email')
        token = request.data.get('token')

        if not email or not token:
            return Response(
                {"error": "Email and token are required"},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            supabase = self.get_supabase_client()

            res = supabase.auth.verify_otp({
                "email": email,
                "token": token,
                "type": "email"
            })

            if not res.user or not res.session:
                return Response(
                    {"error": "OTP verification failed"},
                    status=status.HTTP_401_UNAUTHORIZED
                )

            return Response({
                "access_token": res.session.access_token,
                "refresh_token": res.session.refresh_token,
                "user": {
                    "id": res.user.id,
                    "email": res.user.email
                }
            })

        except Exception as e:
            return Response(
                {"error": str(e)},
                status=status.HTTP_401_UNAUTHORIZED
            )

    @action(detail=False, methods=['post'])
    def refresh_token(self, request):
        refresh_token = request.data.get('refresh_token')

        if not refresh_token:
            return Response(
                {"error": "Refresh token is required"},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            supabase = self.get_supabase_client()

            res = supabase.auth.refresh_session(refresh_token)

            if not res.session:
                return Response(
                    {"error": "Failed to refresh session"},
                    status=status.HTTP_401_UNAUTHORIZED
                )

            return Response({
                "access_token": res.session.access_token,
                "refresh_token": res.session.refresh_token
            })

        except Exception as e:
            return Response(
                {"error": str(e)},
                status=status.HTTP_401_UNAUTHORIZED
            )