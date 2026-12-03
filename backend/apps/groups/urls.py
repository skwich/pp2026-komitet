from django.urls import path

from .views import (
    GroupListCreateView,
    GroupDetailView,
    GroupParticipantsView,
    GroupParticipantDetailView,
    GroupParticipantsImportView,
)


urlpatterns = [
    path(
        "",
        GroupListCreateView.as_view(),
        name="group-list-create",
    ),

    path(
        "<int:group_id>/",
        GroupDetailView.as_view(),
        name="group-detail",
    ),

    path(
        "<int:group_id>/participants/",
        GroupParticipantsView.as_view(),
        name="group-participants",
    ),

    path(
        "<int:group_id>/participants/import/",
        GroupParticipantsImportView.as_view(),
        name="group-participants-import",
    ),

    path(
        "<int:group_id>/participants/<int:participant_id>/",
        GroupParticipantDetailView.as_view(),
        name="group-participant-detail",
    ),
]