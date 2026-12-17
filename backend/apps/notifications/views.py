from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Notification


class NotificationListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        rows = Notification.objects.filter(user=request.user).order_by("-created_at", "-id")[:100]
        return Response([
            {
                "id": item.id,
                "kind": item.kind,
                "title": item.title,
                "message": item.message,
                "fundraising_id": item.related_fundraising_id,
                "created_at": item.created_at,
                "read_at": item.read_at,
            }
            for item in rows
        ])


class NotificationReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, notification_id):
        item = get_object_or_404(Notification, pk=notification_id, user=request.user)
        if item.read_at is None:
            item.read_at = timezone.now()
            item.save(update_fields=["read_at"])
        return Response({"id": item.id, "read": True})
