from django.urls import path

from apps.finance.views import (
    ContributionConfirmationView,
    ContributionReceiptView,
    FundraisingExpenseReceiptView,
    EstimateDiscountView,
    EstimateItemDetailView,
    EstimateItemListCreateView,
    FundraisingEstimateView,
    FundraisingExpensesView,
    FundraisingReportView,
    ParticipantCardView,
    ParticipantCompanionsView,
    ParticipantContributionView,
    ParticipantTransactionsView,
    ParentContributionSubmitView,
    ParentFundraisingReportView,
)
from .views import (
    FundraisingDetailView,
    FundraisingListCreateView,
    FundraisingParticipantsView,
    FundraisingPublishView,
    FundraisingRemindView,
    FundraisingRowsView,
)


urlpatterns = [
    path("", FundraisingListCreateView.as_view(), name="fundraising-list-create"),
    path("<int:fundraising_id>/", FundraisingDetailView.as_view(), name="fundraising-detail"),
    path("<int:fundraising_id>/participants/", FundraisingParticipantsView.as_view(), name="fundraising-participants"),
    path("<int:fundraising_id>/participants/<int:participant_id>/", ParticipantCardView.as_view(), name="fundraising-participant-card"),
    path("<int:fundraising_id>/participants/<int:participant_id>/transactions/", ParticipantTransactionsView.as_view(), name="fundraising-participant-transactions"),
    path("<int:fundraising_id>/participants/<int:participant_id>/companions/", ParticipantCompanionsView.as_view(), name="fundraising-participant-companions"),
    path("<int:fundraising_id>/participants/<int:participant_id>/contributions/", ParticipantContributionView.as_view(), name="fundraising-participant-contribution"),
    path("<int:fundraising_id>/contributions/", FundraisingRowsView.as_view(), {"tab": "contributions"}, name="fundraising-contributions"),
    path("<int:fundraising_id>/contributions/<int:contribution_id>/confirmation/", ContributionConfirmationView.as_view(), name="fundraising-contribution-confirmation"),
    path("<int:fundraising_id>/contributions/<int:contribution_id>/receipt/", ContributionReceiptView.as_view(), name="fundraising-contribution-receipt"),
    path("<int:fundraising_id>/expenses/<int:expense_id>/receipt/", FundraisingExpenseReceiptView.as_view(), name="fundraising-expense-receipt"),
    path("<int:fundraising_id>/parent-contributions/", ParentContributionSubmitView.as_view(), name="fundraising-parent-contributions"),
    path("<int:fundraising_id>/payments/", FundraisingRowsView.as_view(), {"tab": "payments"}, name="fundraising-payments"),
    path("<int:fundraising_id>/publish/", FundraisingPublishView.as_view(), name="fundraising-publish"),
    path("<int:fundraising_id>/remind/", FundraisingRemindView.as_view(), name="fundraising-remind"),
    path("<int:fundraising_id>/estimate/", FundraisingEstimateView.as_view(), name="fundraising-estimate"),
    path("<int:fundraising_id>/estimate/items/", EstimateItemListCreateView.as_view(), name="fundraising-estimate-items"),
    path("<int:fundraising_id>/estimate/items/<int:item_id>/", EstimateItemDetailView.as_view(), name="fundraising-estimate-item-detail"),
    path("<int:fundraising_id>/estimate/discounts/", EstimateDiscountView.as_view(), name="fundraising-estimate-discounts"),
    path("<int:fundraising_id>/expenses/", FundraisingExpensesView.as_view(), name="fundraising-expenses"),
    path("<int:fundraising_id>/report/", FundraisingReportView.as_view(), name="fundraising-report"),
    path("<int:fundraising_id>/parent-report/", ParentFundraisingReportView.as_view(), name="fundraising-parent-report"),
]
