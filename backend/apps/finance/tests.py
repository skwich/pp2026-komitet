from decimal import Decimal

from django.test import TestCase

from apps.accounts.models import User
from apps.fundraising.models import Fundraising, FundraisingGroup, FundraisingParticipant
from apps.groups.models import ClassGroup, TreasurerAssignment, Child

from .calculations import get_accrual_snapshot, get_estimate_totals, get_finance_overview
from .models import (
    Contribution,
    EstimateItem,
    FundraisingExpense,
    ParticipantCompanions,
    ParticipantDiscount,
    ParticipantSettlement,
)


class FinanceCalculationTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            phone="+79990000001",
            full_name="Тестовый Казначей",
            password="test-password",
        )
        self.group = ClassGroup.objects.create(name="5А", created_by=self.user)
        self.assignment = TreasurerAssignment.objects.create(
            group=self.group,
            user=self.user,
            assigned_by=self.user,
        )
        self.fundraising = Fundraising.objects.create(
            name="Экскурсия",
            fundraiser_type="targeted",
            status="draft",
            due_date="2027-01-31",
            payment_mode="before-purchases",
            calculation_basis="estimate",
            treasurer_assignment=self.assignment,
        )
        self.fundraising_group = FundraisingGroup.objects.create(
            fundraising=self.fundraising,
            group=self.group,
        )
        self.participant_one = self._participant("Иванов Иван")
        self.participant_two = self._participant("Петров Пётр")

    def _participant(self, name):
        child = Child.objects.create(full_name=name)
        return FundraisingParticipant.objects.create(
            fundraising_group=self.fundraising_group,
            child=child,
        )

    def test_equal_participants_divides_only_between_selected_children(self):
        EstimateItem.objects.create(
            fundraising=self.fundraising,
            title="Автобус",
            division_rule="equal_participants",
            planned=Decimal("600.00"),
        )
        snapshot = get_accrual_snapshot(self.fundraising)
        self.assertEqual(snapshot["accruals"][self.participant_one.id], Decimal("300.00"))
        self.assertEqual(snapshot["accruals"][self.participant_two.id], Decimal("300.00"))

    def test_equal_children_includes_accompanying_children_but_not_adults(self):
        ParticipantCompanions.objects.create(participant=self.participant_one, children=1, adults=2)
        EstimateItem.objects.create(
            fundraising=self.fundraising,
            title="Билеты детям",
            division_rule="equal_children",
            planned=Decimal("600.00"),
        )
        totals = get_estimate_totals(self.fundraising)
        self.assertEqual(totals["items"][0]["per_child"], "200.00")
        self.assertEqual(totals["items"][0]["per_accompanying_child"], "200.00")
        self.assertEqual(totals["items"][0]["per_accompanying_adult"], "0.00")
        snapshot = get_accrual_snapshot(self.fundraising)
        self.assertEqual(snapshot["accruals"][self.participant_one.id], Decimal("400.00"))
        self.assertEqual(snapshot["accruals"][self.participant_two.id], Decimal("200.00"))

    def test_all_attendees_rule_includes_adults_and_children(self):
        ParticipantCompanions.objects.create(participant=self.participant_one, children=1, adults=1)
        EstimateItem.objects.create(
            fundraising=self.fundraising,
            title="Питание",
            division_rule="by_items",
            planned=Decimal("600.00"),
        )
        totals = get_estimate_totals(self.fundraising)
        self.assertEqual(totals["items"][0]["per_child"], "150.00")
        self.assertEqual(totals["items"][0]["per_accompanying_adult"], "150.00")
        self.assertEqual(totals["items"][0]["per_accompanying_child"], "150.00")


    def test_rounding_remainder_is_distributed_without_creating_extra_cents(self):
        third_participant = self._participant("Сидоров Сидор")
        EstimateItem.objects.create(
            fundraising=self.fundraising,
            title="Материалы",
            division_rule="equal_participants",
            planned=Decimal("100.00"),
        )
        snapshot = get_accrual_snapshot(self.fundraising)
        self.assertEqual(snapshot["accruals"][self.participant_one.id], Decimal("33.34"))
        self.assertEqual(snapshot["accruals"][self.participant_two.id], Decimal("33.33"))
        self.assertEqual(snapshot["accruals"][third_participant.id], Decimal("33.33"))
        self.assertEqual(sum(snapshot["accruals"].values()), Decimal("100.00"))

    def test_discount_reduces_participant_accrual(self):
        EstimateItem.objects.create(
            fundraising=self.fundraising,
            title="Экскурсия",
            division_rule="equal_participants",
            planned=Decimal("600.00"),
        )
        ParticipantDiscount.objects.create(
            participant=self.participant_one,
            amount=Decimal("50.00"),
            reason="Льгота",
            created_by=self.user,
        )
        snapshot = get_accrual_snapshot(self.fundraising)
        self.assertEqual(snapshot["accruals"][self.participant_one.id], Decimal("250.00"))

    def test_actual_expenses_are_distributed_by_number_of_attendees(self):
        self.fundraising.calculation_basis = "actual-expenses"
        self.fundraising.save(update_fields=["calculation_basis"])
        ParticipantCompanions.objects.create(participant=self.participant_one, adults=1)
        FundraisingExpense.objects.create(
            fundraising=self.fundraising,
            date="2026-12-10",
            category="Автобус",
            amount=Decimal("900.00"),
            refund_amount=Decimal("100.00"),
            payment_source="treasurer_personal",
            created_by=self.user,
        )
        snapshot = get_accrual_snapshot(self.fundraising)
        self.assertEqual(snapshot["accruals"][self.participant_one.id], Decimal("533.34"))
        self.assertEqual(snapshot["accruals"][self.participant_two.id], Decimal("266.66"))
        self.assertEqual(sum(snapshot["accruals"].values()), Decimal("800.00"))

    def test_overview_separates_total_expenses_from_cash_expenses(self):
        self.fundraising.calculation_basis = "actual-expenses"
        self.fundraising.save(update_fields=["calculation_basis"])
        Contribution.objects.create(
            fundraising=self.fundraising,
            participant=self.participant_one,
            date="2026-12-10",
            amount=Decimal("1000.00"),
            payment_method="transfer",
            created_by=self.user,
        )
        FundraisingExpense.objects.create(
            fundraising=self.fundraising,
            date="2026-12-11",
            category="Покупка из фонда",
            amount=Decimal("300.00"),
            payment_source="fundraising",
            created_by=self.user,
        )
        FundraisingExpense.objects.create(
            fundraising=self.fundraising,
            date="2026-12-11",
            category="Покупка за свои",
            amount=Decimal("200.00"),
            payment_source="treasurer_personal",
            created_by=self.user,
        )
        overview = get_finance_overview(self.fundraising)
        self.assertEqual(overview["paid"], Decimal("1000.00"))
        self.assertEqual(overview["spent"], Decimal("500.00"))
        self.assertEqual(overview["balance"], Decimal("700.00"))
        self.assertEqual(overview["treasurer_personal_expenses"], Decimal("200.00"))

    def test_overview_includes_final_settlement_of_exited_participant(self):
        EstimateItem.objects.create(
            fundraising=self.fundraising,
            title="Экскурсия",
            division_rule="equal_participants",
            planned=Decimal("600.00"),
        )
        ParticipantSettlement.objects.create(
            participant=self.participant_one,
            accrued_at_exit=Decimal("100.00"),
            refund_amount=Decimal("200.00"),
        )
        self.participant_one.is_participating = False
        self.participant_one.save(update_fields=["is_participating"])

        overview = get_finance_overview(self.fundraising)

        # Оставшийся участник пересчитывается на всю смету (600 ₽),
        # а итоговое начисление ушедшего участника остаётся зафиксированным (100 ₽).
        self.assertEqual(overview["accrued"], Decimal("700.00"))
        self.assertEqual(overview["remaining"], Decimal("600.00"))
        self.assertEqual(overview["active_participant_count"], 1)
