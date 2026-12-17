import uuid

import django.core.validators
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ("fundraising", "0002_fundraising_draft_status"),
    ]

    operations = [
        migrations.CreateModel(
            name="EstimateItem",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("title", models.CharField(max_length=255, verbose_name="Статья затрат")),
                ("division_rule", models.CharField(choices=[("equal_participants", "Поровну между участниками сбора"), ("equal_children", "Поровну между детьми"), ("by_items", "Между всеми участниками и сопровождающими")], default="equal_participants", max_length=30, verbose_name="Правило распределения")),
                ("planned", models.DecimalField(decimal_places=2, max_digits=12, validators=[django.core.validators.MinValueValidator(0.01)], verbose_name="Плановая сумма")),
                ("created_at", models.DateTimeField(auto_now_add=True, verbose_name="Создано")),
                ("updated_at", models.DateTimeField(auto_now=True, verbose_name="Обновлено")),
                ("fundraising", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="estimate_items", to="fundraising.fundraising", verbose_name="Сбор")),
            ],
            options={"verbose_name": "Статья сметы", "verbose_name_plural": "Статьи сметы", "ordering": ["id"]},
        ),
        migrations.CreateModel(
            name="ParticipantCompanions",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("adults", models.PositiveSmallIntegerField(default=0, verbose_name="Взрослые сопровождающие")),
                ("children", models.PositiveSmallIntegerField(default=0, verbose_name="Дети-сопровождающие")),
                ("updated_at", models.DateTimeField(auto_now=True, verbose_name="Обновлено")),
                ("participant", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name="companion_counts", to="fundraising.fundraisingparticipant", verbose_name="Участник сбора")),
            ],
            options={"verbose_name": "Сопровождающие", "verbose_name_plural": "Сопровождающие"},
        ),
        migrations.CreateModel(
            name="ParticipantDiscount",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("amount", models.DecimalField(decimal_places=2, max_digits=12, validators=[django.core.validators.MinValueValidator(0.01)], verbose_name="Сумма скидки")),
                ("reason", models.CharField(blank=True, default="", max_length=500, verbose_name="Причина")),
                ("created_at", models.DateTimeField(auto_now_add=True, verbose_name="Создано")),
                ("created_by", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="created_participant_discounts", to=settings.AUTH_USER_MODEL)),
                ("participant", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="discounts", to="fundraising.fundraisingparticipant", verbose_name="Участник сбора")),
            ],
            options={"verbose_name": "Индивидуальная скидка", "verbose_name_plural": "Индивидуальные скидки", "ordering": ["-created_at"]},
        ),
        migrations.CreateModel(
            name="FundraisingExpense",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("date", models.DateField(verbose_name="Дата расхода")),
                ("category", models.CharField(max_length=255, verbose_name="Статья расхода")),
                ("amount", models.DecimalField(decimal_places=2, max_digits=12, validators=[django.core.validators.MinValueValidator(0.01)], verbose_name="Сумма покупки")),
                ("refund_amount", models.DecimalField(decimal_places=2, default=0, max_digits=12, validators=[django.core.validators.MinValueValidator(0)], verbose_name="Возврат от продавца")),
                ("payment_source", models.CharField(choices=[("fundraising", "Средства сбора"), ("treasurer_personal", "Личные средства казначея")], default="fundraising", max_length=30, verbose_name="Источник оплаты")),
                ("description", models.TextField(blank=True, default="", verbose_name="Описание")),
                ("receipt", models.FileField(blank=True, null=True, upload_to="fundraising/expenses/%Y/%m/", verbose_name="Чек")),
                ("created_at", models.DateTimeField(auto_now_add=True, verbose_name="Создано")),
                ("created_by", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="recorded_fundraising_expenses", to=settings.AUTH_USER_MODEL)),
                ("fundraising", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="expenses", to="fundraising.fundraising", verbose_name="Сбор")),
            ],
            options={"verbose_name": "Расход по сбору", "verbose_name_plural": "Расходы по сбору", "ordering": ["-date", "-id"]},
        ),
        migrations.CreateModel(
            name="Contribution",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("date", models.DateField(verbose_name="Дата взноса")),
                ("amount", models.DecimalField(decimal_places=2, max_digits=12, validators=[django.core.validators.MinValueValidator(0.01)], verbose_name="Сумма")),
                ("payment_method", models.CharField(choices=[("cash", "Наличные"), ("transfer", "Перевод")], max_length=20, verbose_name="Способ оплаты")),
                ("confirmation", models.CharField(choices=[("pending", "Ожидает подтверждения"), ("confirmed", "Подтверждён"), ("rejected", "Отклонён")], default="confirmed", max_length=20, verbose_name="Подтверждение")),
                ("receipt", models.FileField(blank=True, null=True, upload_to="fundraising/contributions/%Y/%m/", verbose_name="Чек")),
                ("created_at", models.DateTimeField(auto_now_add=True, verbose_name="Создано")),
                ("created_by", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="recorded_contributions", to=settings.AUTH_USER_MODEL)),
                ("fundraising", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="contributions", to="fundraising.fundraising", verbose_name="Сбор")),
                ("participant", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="contributions", to="fundraising.fundraisingparticipant", verbose_name="Участник сбора")),
            ],
            options={"verbose_name": "Взнос", "verbose_name_plural": "Взносы", "ordering": ["-date", "-id"]},
        ),
        migrations.CreateModel(
            name="RefundQuote",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("fund_balance", models.DecimalField(decimal_places=2, max_digits=12)),
                ("participant_count", models.PositiveIntegerField()),
                ("amount", models.DecimalField(decimal_places=2, max_digits=12)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("used_at", models.DateTimeField(blank=True, null=True)),
                ("participant", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="refund_quotes", to="fundraising.fundraisingparticipant")),
            ],
            options={"verbose_name": "Расчёт возврата", "verbose_name_plural": "Расчёты возврата"},
        ),
        migrations.CreateModel(
            name="ParticipantRefund",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("date", models.DateField(auto_now_add=True, verbose_name="Дата возврата")),
                ("amount", models.DecimalField(decimal_places=2, max_digits=12)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("created_by", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="recorded_participant_refunds", to=settings.AUTH_USER_MODEL)),
                ("fundraising", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="participant_refunds", to="fundraising.fundraising")),
                ("participant", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="refunds", to="fundraising.fundraisingparticipant")),
                ("quote", models.OneToOneField(on_delete=django.db.models.deletion.PROTECT, related_name="refund", to="finance.refundquote")),
            ],
            options={"verbose_name": "Возврат участнику", "verbose_name_plural": "Возвраты участникам", "ordering": ["-date", "-id"]},
        ),
        migrations.CreateModel(
            name="ParticipantSettlement",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("accrued_at_exit", models.DecimalField(decimal_places=2, max_digits=12)),
                ("refund_amount", models.DecimalField(decimal_places=2, default=0, max_digits=12)),
                ("settled_at", models.DateTimeField(auto_now_add=True)),
                ("participant", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name="settlement", to="fundraising.fundraisingparticipant")),
            ],
            options={"verbose_name": "Расчёт при выходе участника", "verbose_name_plural": "Расчёты при выходе участников"},
        ),
        migrations.AddConstraint(model_name="estimateitem", constraint=models.CheckConstraint(condition=models.Q(("planned__gt", 0)), name="estimate_item_planned_positive")),
        migrations.AddConstraint(model_name="participantdiscount", constraint=models.CheckConstraint(condition=models.Q(("amount__gt", 0)), name="participant_discount_positive")),
        migrations.AddConstraint(model_name="fundraisingexpense", constraint=models.CheckConstraint(condition=models.Q(("amount__gt", 0)), name="fundraising_expense_amount_positive")),
        migrations.AddConstraint(model_name="fundraisingexpense", constraint=models.CheckConstraint(condition=models.Q(("refund_amount__gte", 0)), name="fundraising_expense_refund_nonnegative")),
        migrations.AddConstraint(model_name="fundraisingexpense", constraint=models.CheckConstraint(condition=models.Q(("refund_amount__lte", models.F("amount"))), name="fundraising_expense_refund_lte_amount")),
        migrations.AddConstraint(model_name="contribution", constraint=models.CheckConstraint(condition=models.Q(("amount__gt", 0)), name="contribution_amount_positive")),
        migrations.AddConstraint(model_name="participantrefund", constraint=models.CheckConstraint(condition=models.Q(("amount__gt", 0)), name="participant_refund_positive")),
    ]
