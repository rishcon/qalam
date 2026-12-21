"""Administrative commands. Run on the server: python -m app.cli <command>.

create-owner     Create the single owner account (password from QALAM_OWNER_PASSWORD or prompt).
reset-password   Set a new owner password and revoke all sessions.
"""

import argparse
import asyncio
import getpass
import os
import sys

from sqlalchemy import func, select, update

from app.core.security import hash_password, validate_new_password
from app.db.base import utcnow
from app.db.session import get_sessionmaker
from app.models import User, UserSession


def _read_password() -> str:
    env = os.environ.get("QALAM_OWNER_PASSWORD")
    if env:
        return env
    first = getpass.getpass("Пароль: ")
    second = getpass.getpass("Повторите пароль: ")
    if first != second:
        sys.exit("Пароли не совпадают.")
    return first


async def create_owner(username: str) -> None:
    async with get_sessionmaker()() as db:
        if (await db.scalar(select(func.count()).select_from(User))) > 0:
            sys.exit("Учётная запись владельца уже существует. Используйте reset-password.")
        password = _read_password()
        if problem := validate_new_password(password):
            sys.exit(problem)
        db.add(User(username=username.strip().lower(), password_hash=hash_password(password)))
        await db.commit()
    print(f"Владелец «{username}» создан.")


async def reset_password(username: str) -> None:
    async with get_sessionmaker()() as db:
        user = await db.scalar(select(User).where(User.username == username.strip().lower()))
        if user is None:
            sys.exit("Пользователь не найден.")
        password = _read_password()
        if problem := validate_new_password(password):
            sys.exit(problem)
        user.password_hash = hash_password(password)
        user.password_changed_at = utcnow()
        await db.execute(
            update(UserSession)
            .where(UserSession.user_id == user.id, UserSession.revoked_at.is_(None))
            .values(revoked_at=utcnow())
        )
        await db.commit()
    print("Пароль изменён, все сессии завершены.")


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    sub = parser.add_subparsers(dest="command", required=True)
    for name in ("create-owner", "reset-password"):
        p = sub.add_parser(name)
        p.add_argument("--username", required=True)
    args = parser.parse_args()
    if args.command == "create-owner":
        asyncio.run(create_owner(args.username))
    else:
        asyncio.run(reset_password(args.username))


if __name__ == "__main__":
    main()
