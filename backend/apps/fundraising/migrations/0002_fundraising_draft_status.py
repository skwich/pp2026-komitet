from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("fundraising", "0001_initial"),
    ]

    operations = [
        migrations.AlterField(
            model_name="fundraising",
            name="status",
            field=models.CharField(
                choices=[
                    ("draft", "Черновик"),
                    ("active", "Идёт сбор"),
                    ("closed", "Закрыт"),
                ],
                default="draft",
                max_length=20,
                verbose_name="Статус",
            ),
        ),
        migrations.AlterField(
            model_name="fundraising",
            name="published_at",
            field=models.DateTimeField(
                blank=True,
                null=True,
                verbose_name="Дата публикации",
            ),
        ),
    ]
