from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [
        ("finance", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="fundraisingexpense",
            name="estimate_item",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="actual_expenses",
                to="finance.estimateitem",
                verbose_name="Статья предварительной сметы",
            ),
        ),
    ]
