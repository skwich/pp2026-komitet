from django.conf import settings
from django.db import models


class Notification(models.Model):
    """Внутреннее уведомление пользователя."""

    KIND_CHOICES = [
        ("fundraising_reminder", "Напоминание о сборе"),
        ("contribution_status", "Статус подтверждения взноса"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
        verbose_name="Получатель",
    )
    kind = models.CharField(max_length=40, choices=KIND_CHOICES, default="fundraising_reminder")
    title = models.CharField(max_length=255)
    message = models.TextField()
    related_fundraising_id = models.PositiveBigIntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Уведомление"
        verbose_name_plural = "Уведомления"
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.title}: {self.user}"
