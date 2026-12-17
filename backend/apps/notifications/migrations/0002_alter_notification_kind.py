from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("notifications", "0001_initial")]

    operations = [
        migrations.AlterField(
            model_name="notification",
            name="kind",
            field=models.CharField(
                choices=[
                    ("fundraising_reminder", "Напоминание о сборе"),
                    ("contribution_status", "Статус подтверждения взноса"),
                ],
                default="fundraising_reminder",
                max_length=40,
            ),
        ),
    ]
