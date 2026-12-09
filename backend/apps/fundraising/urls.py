from django.urls import path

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
    path(
        "<int:fundraising_id>/participants/",
        FundraisingParticipantsView.as_view(),
        name="fundraising-participants",
    ),
    path(
        "<int:fundraising_id>/contributions/",
        FundraisingRowsView.as_view(),
        {"tab": "contributions"},
        name="fundraising-contributions",
    ),
    path(
        "<int:fundraising_id>/payments/",
        FundraisingRowsView.as_view(),
        {"tab": "payments"},
        name="fundraising-payments",
    ),
    path(
        "<int:fundraising_id>/publish/",
        FundraisingPublishView.as_view(),
        name="fundraising-publish",
    ),
    path(
        "<int:fundraising_id>/remind/",
        FundraisingRemindView.as_view(),
        name="fundraising-remind",
    ),
]
