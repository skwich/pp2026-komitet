import re


def normalize_phone(value: str) -> str:
    """
    Проверяет российский номер телефона.

    Формат: 7XXXXXXXXXX (11 цифр).
    Знак + в начале допускается.
    """

    phone = re.sub(r"[\s()-]", "", value.strip())

    if phone.startswith("+"):
        phone = phone[1:]

    if not re.fullmatch(r"7\d{10}", phone):
        raise ValueError(
            "Номер телефона должен начинаться с 7 "
            "и содержать ровно 11 цифр."
        )

    return phone