import os
import sys
from pathlib import Path

import psycopg
from dotenv import load_dotenv


def main() -> int:
    load_dotenv(Path(__file__).resolve().parents[1] / ".env", interpolate=False)
    url = os.getenv("DATABASE_URL")
    if not url:
        print("backend/.env dosyasında DATABASE_URL değerini doldurun.", file=sys.stderr)
        return 1

    try:
        with psycopg.connect(url, connect_timeout=10) as connection:
            rows = connection.execute("SELECT id, name FROM public.skills ORDER BY id").fetchall()
    except psycopg.errors.UndefinedTable:
        print("Bağlantı kuruldu ancak public.skills tablosu bulunamadı.", file=sys.stderr)
        return 1
    except psycopg.Error as error:
        print(f"PostgreSQL kontrolü başarısız ({type(error).__name__}). "
              "Bağlantı adresini, parolayı ve okuma yetkisini kontrol edin.", file=sys.stderr)
        return 1

    print(f"public.skills okundu. Kayıt sayısı: {len(rows)}")
    for skill_id, name in rows:
        print(f"{skill_id}  {name}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
