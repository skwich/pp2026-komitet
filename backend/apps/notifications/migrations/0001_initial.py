import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = [migrations.swappable_dependency(settings.AUTH_USER_MODEL)]

    operations = [
        migrations.CreateModel(
            name="Notification",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("kind", models.CharField(choices=[("fundraising_reminder", "Напоминание о сборе")], default="fundraising_reminder", max_length=40)),
                ("title", models.CharField(max_length=255)),
                ("message", models.TextField()),
                ("related_fundraising_id", models.PositiveBigIntegerField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("read_at", models.DateTimeField(blank=True, null=True)),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="notifications", to=settings.AUTH_USER_MODEL, verbose_name="Получатель")),
            ],
            options={"verbose_name": "Уведомление", "verbose_name_plural": "Уведомления", "ordering": ["-created_at", "-id"]},
        ),
    ]
