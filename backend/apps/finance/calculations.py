from collections import defaultdict
from decimal import Decimal, ROUND_DOWN, ROUND_HALF_UP

from django.db.models import Sum

from apps.fundraising.models import FundraisingParticipant
from .models import (
    Contribution,
    EstimateItem,
    FundraisingExpense,
    ParticipantCompanions,
    ParticipantDiscount,
    ParticipantRefund,
    ParticipantSettlement,
)

CENT = Decimal("0.01")
ZERO = Decimal("0.00")


def money(value):
    return Decimal(value or 0).quantize(CENT, rounding=ROUND_HALF_UP)


def money_string(value):
    return f"{money(value):.2f}"


def _sum(queryset, field):
    return money(queryset.aggregate(total=Sum(field))["total"] or ZERO)


def _net_expense_total(queryset):
    return money(sum((row.amount - row.refund_amount for row in queryset), ZERO))


def _active_participants(fundraising):
    return list(
        FundraisingParticipant.objects.filter(
            fundraising_group__fundraising=fundraising,
            is_participating=True,
        )
        .select_related("child", "fundraising_group__group")
        .order_by("id")
    )


def _companion_counts(participants):
    counts = {
        participant_id: {"adults": 0, "children": 0}
        for participant_id in (item.id for item in participants)
    }
    if not counts:
        return counts
    rows = ParticipantCompanions.objects.filter(participant_id__in=counts)
    for row in rows:
        counts[row.participant_id] = {"adults": row.adults, "children": row.children}
    return counts


def _discounts_by_participant(participant_ids):
    result = defaultdict(lambda: ZERO)
    if not participant_ids:
        return result
    for row in ParticipantDiscount.objects.filter(participant_id__in=participant_ids).values("participant_id").annotate(total=Sum("amount")):
        result[row["participant_id"]] = money(row["total"])
    return result


def _base_share(total, people_count):
    """Округляет базовую долю вниз, чтобы распределение не создавало лишние копейки."""
    if people_count <= 0:
        return ZERO
    return (money(total) / Decimal(people_count)).quantize(CENT, rounding=ROUND_DOWN)


def _allocate_attendee_costs(total, participants, companions, include_adults, include_companion_children):
    """Распределяет сумму по людям и добавляет остаточные копейки первым участникам.

    Это гарантирует, что сумма начислений равна исходной сумме до копейки.
    Порядок распределения стабилен: участники сортируются по id, а дополнительные
    места сопровождающих учитываются после основного ребёнка.
    """
    total = money(total)
    head_counts = {}
    for participant in participants:
        companion = companions[participant.id]
        head_counts[participant.id] = (
            1
            + (companion["adults"] if include_adults else 0)
            + (companion["children"] if include_companion_children else 0)
        )

    people_count = sum(head_counts.values())
    if people_count <= 0:
        return ZERO, {participant.id: ZERO for participant in participants}

    base = _base_share(total, people_count)
    allocations = {
        participant.id: money(base * Decimal(head_counts[participant.id]))
        for participant in participants
    }
    remainder = money(total - base * Decimal(people_count))
    remaining_cents = int((remainder / CENT).to_integral_value(rounding=ROUND_DOWN))

    for participant in participants:
        if remaining_cents <= 0:
            break
        extra_heads = min(head_counts[participant.id], remaining_cents)
        allocations[participant.id] = money(allocations[participant.id] + CENT * extra_heads)
        remaining_cents -= extra_heads

    return base, allocations


def _estimate_shares(item, participant_count, total_adults, total_accompanying_children):
    """Базовая доля ребёнка, взрослого и сопровождающего ребёнка для интерфейса сметы."""
    planned = money(item.planned)
    if participant_count <= 0:
        return ZERO, ZERO, ZERO

    if item.division_rule == "equal_participants":
        per_child = _base_share(planned, participant_count)
        return per_child, ZERO, ZERO

    if item.division_rule == "equal_children":
        denominator = participant_count + total_accompanying_children
        per_child = _base_share(planned, denominator)
        return per_child, ZERO, per_child

    denominator = participant_count + total_adults + total_accompanying_children
    per_person = _base_share(planned, denominator)
    return per_person, per_person, per_person


def _allocate_estimate_item(item, participants, companions):
    if item.division_rule == "equal_participants":
        _, allocations = _allocate_attendee_costs(
            item.planned, participants, companions,
            include_adults=False,
            include_companion_children=False,
        )
        return allocations
    if item.division_rule == "equal_children":
        _, allocations = _allocate_attendee_costs(
            item.planned, participants, companions,
            include_adults=False,
            include_companion_children=True,
        )
        return allocations
    _, allocations = _allocate_attendee_costs(
        item.planned, participants, companions,
        include_adults=True,
        include_companion_children=True,
    )
    return allocations

def get_accrual_snapshot(fundraising, include_discounts=True):
    """Считает начисления всем активным участникам в рамках одного сбора."""
    participants = _active_participants(fundraising)
    participant_ids = [item.id for item in participants]
    companions = _companion_counts(participants)
    discounts = _discounts_by_participant(participant_ids) if include_discounts else {}

    gross_accruals = {participant.id: ZERO for participant in participants}
    if fundraising.calculation_basis == "actual-expenses":
        expenses = list(FundraisingExpense.objects.filter(fundraising=fundraising))
        actual_total = _net_expense_total(expenses)
        _, allocations = _allocate_attendee_costs(
            actual_total,
            participants,
            companions,
            include_adults=True,
            include_companion_children=True,
        )
        gross_accruals.update(allocations)
    else:
        items = list(EstimateItem.objects.filter(fundraising=fundraising).order_by("id"))
        for item in items:
            item_allocations = _allocate_estimate_item(item, participants, companions)
            for participant in participants:
                gross_accruals[participant.id] += item_allocations.get(participant.id, ZERO)

    accruals = {}
    for participant in participants:
        gross = money(gross_accruals[participant.id])
        gross_accruals[participant.id] = gross
        discount = discounts.get(participant.id, ZERO)
        accruals[participant.id] = max(ZERO, money(gross - discount))

    return {
        "participants": participants,
        "companions": companions,
        "accruals": accruals,
        "gross_accruals": gross_accruals,
    }

def get_participant_financials(participant, fundraising=None):
    fundraising = fundraising or participant.fundraising_group.fundraising
    settlement = ParticipantSettlement.objects.filter(participant=participant).first()
    if settlement:
        accrued = money(settlement.accrued_at_exit)
    else:
        snapshot = get_accrual_snapshot(fundraising)
        accrued = snapshot["accruals"].get(participant.id, ZERO)

    contributions = Contribution.objects.filter(
        participant=participant,
        confirmation="confirmed",
    )
    refunds = ParticipantRefund.objects.filter(participant=participant)
    paid = money(_sum(contributions, "amount") - _sum(refunds, "amount"))
    remaining = ZERO if settlement else max(ZERO, money(accrued - paid))
    return {
        "accrued": accrued,
        "paid": paid,
        "remaining": remaining,
    }


def get_finance_overview(fundraising):
    snapshot = get_accrual_snapshot(fundraising)
    participant_rows = build_participant_rows(fundraising, snapshot=snapshot)
    accrued = money(sum((Decimal(row["accrued"]) for row in participant_rows), ZERO))
    remaining = money(sum((Decimal(row["remaining"]) for row in participant_rows), ZERO))

    all_contributions = Contribution.objects.filter(
        fundraising=fundraising,
        confirmation="confirmed",
    )
    all_refunds = ParticipantRefund.objects.filter(fundraising=fundraising)
    paid = money(_sum(all_contributions, "amount") - _sum(all_refunds, "amount"))

    expenses = list(FundraisingExpense.objects.filter(fundraising=fundraising))
    spent = _net_expense_total(expenses)
    paid_from_fund = _net_expense_total(
        [item for item in expenses if item.payment_source == "fundraising"]
    )
    cash_balance = money(paid - paid_from_fund)
    personal_expenses = _net_expense_total(
        [item for item in expenses if item.payment_source == "treasurer_personal"]
    )

    return {
        "accrued": accrued,
        "paid": paid,
        "spent": spent,
        "remaining": remaining,
        "balance": cash_balance,
        "cash_balance": cash_balance,
        "treasurer_personal_expenses": personal_expenses,
        "active_participant_count": len(snapshot["participants"]),
    }


def get_estimate_totals(fundraising):
    participants = _active_participants(fundraising)
    companions = _companion_counts(participants)
    total_adults = sum(value["adults"] for value in companions.values())
    total_companion_children = sum(value["children"] for value in companions.values())
    items = list(EstimateItem.objects.filter(fundraising=fundraising).order_by("id"))
    totals = {
        "planned": ZERO,
        "per_child": ZERO,
        "per_accompanying_adult": ZERO,
        "per_accompanying_child": ZERO,
    }
    result_items = []
    for item in items:
        per_child, per_adult, per_companion_child = _estimate_shares(
            item,
            len(participants),
            total_adults,
            total_companion_children,
        )
        planned = money(item.planned)
        totals["planned"] += planned
        totals["per_child"] += per_child
        totals["per_accompanying_adult"] += per_adult
        totals["per_accompanying_child"] += per_companion_child
        result_items.append({
            "id": item.id,
            "title": item.title,
            "division_rule": item.division_rule,
            "planned": money_string(planned),
            "per_child": money_string(per_child),
            "per_accompanying_adult": money_string(per_adult),
            "per_accompanying_child": money_string(per_companion_child),
        })
    return {
        "items": result_items,
        "totals": {key: money_string(value) for key, value in totals.items()},
    }


def build_participant_rows(fundraising, participants=None, snapshot=None):
    participants = participants if participants is not None else list(
        FundraisingParticipant.objects.filter(fundraising_group__fundraising=fundraising)
        .select_related("child", "fundraising_group__group")
        .order_by("child__full_name", "id")
    )
    snapshot = snapshot or get_accrual_snapshot(fundraising)
    active_accruals = snapshot["accruals"]
    discounts = _discounts_by_participant([item.id for item in participants])
    contributions_by_participant = defaultdict(lambda: ZERO)
    for row in Contribution.objects.filter(
        participant__in=participants,
        confirmation="confirmed",
    ).values("participant_id").annotate(total=Sum("amount")):
        contributions_by_participant[row["participant_id"]] = money(row["total"])
    refunds_by_participant = defaultdict(lambda: ZERO)
    for row in ParticipantRefund.objects.filter(participant__in=participants).values("participant_id").annotate(total=Sum("amount")):
        refunds_by_participant[row["participant_id"]] = money(row["total"])

    result = []
    for participant in participants:
        settlement = ParticipantSettlement.objects.filter(participant=participant).first()
        accrued = money(settlement.accrued_at_exit) if settlement else active_accruals.get(participant.id, ZERO)
        paid = money(contributions_by_participant[participant.id] - refunds_by_participant[participant.id])
        remaining = ZERO if settlement else max(ZERO, money(accrued - paid))
        result.append({
            "id": str(participant.id),
            "child_name": participant.child.full_name,
            "group_name": participant.fundraising_group.group.name,
            "accrued": money_string(accrued),
            "paid": money_string(paid),
            "remaining": money_string(remaining),
            "is_participating": participant.is_participating,
            "discount": money_string(discounts[participant.id]),
        })
    return result


def create_refund_preview(participant):
    fundraising = participant.fundraising_group.fundraising
    if not participant.is_participating:
        raise ValueError("Участник уже исключён из сбора.")
    if ParticipantSettlement.objects.filter(participant=participant).exists():
        raise ValueError("Для участника уже выполнен окончательный расчёт.")

    overview = get_finance_overview(fundraising)
    count = overview["active_participant_count"]
    if count <= 0 or overview["cash_balance"] <= ZERO:
        amount = ZERO
    else:
        share = money(overview["cash_balance"] / Decimal(count))
        participant_finances = get_participant_financials(participant, fundraising)
        amount = min(share, participant_finances["paid"])
        amount = max(ZERO, money(amount))

    from .models import RefundQuote
    quote = RefundQuote.objects.create(
        participant=participant,
        fund_balance=overview["cash_balance"],
        participant_count=count,
        amount=amount,
    )
    return {
        "quote_id": str(quote.id),
        "fund_balance": money_string(overview["cash_balance"]),
        "participant_count": count,
        "amount": money_string(amount),
    }
