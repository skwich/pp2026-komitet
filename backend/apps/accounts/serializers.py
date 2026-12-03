
import re

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password

from .phone import normalize_phone

from rest_framework import serializers


User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    """Безопасное представление данных пользователя."""

    class Meta:
        model = User
        fields = ("id", "phone", "full_name")


class RegistrationSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=255)
    phone = serializers.CharField(max_length=20)
    password = serializers.CharField(
        write_only=True,
        trim_whitespace=False
    )

    role = serializers.ChoiceField(
        choices=("parent", "treasurer"),
        default="parent"
    )

    def validate_full_name(self, value):
        value = value.strip()

        if not value:
            raise serializers.ValidationError("Введите ФИО.")

        return value

    def validate_phone(self, value):
        try:
            value = normalize_phone(value)
        except ValueError as error:
            raise serializers.ValidationError(str(error))

        if User.objects.filter(phone=value).exists():
            raise serializers.ValidationError(
                "Пользователь с таким номером уже зарегистрирован."
            )

        return value

    def validate_password(self, value):
        validate_password(value)
        return value

    def create(self, validated_data):
        role = validated_data.pop("role")

        return User.objects.create_user(
            registration_role=role,
            **validated_data
        )


class LoginSerializer(serializers.Serializer):
    phone = serializers.CharField(max_length=20)
    password = serializers.CharField(
        write_only=True,
        trim_whitespace=False
    )

    def validate_phone(self, value):
        try:
            return normalize_phone(value)
        except ValueError as error:
            raise serializers.ValidationError(str(error))
