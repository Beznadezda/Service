#!/bin/sh
# Точка входа контейнера API.
# В проде (ENVIRONMENT != development) сначала применяем миграции БД
# (sql-migrate up идемпотентен — накатываются только новые), затем стартуем API.
# В dev миграции применяются через initdb postgres, поэтому здесь их пропускаем.

set -u

if [ "${ENVIRONMENT:-production}" = "development" ]; then
  echo "[entrypoint] ENVIRONMENT=development — пропускаю авто-миграции."
  exec ./main
fi

echo "[entrypoint] Применяю миграции БД (sql-migrate up, env=production)..."
attempt=1
max=5
while [ "$attempt" -le "$max" ]; do
  if sql-migrate up -config=dbconfig.yml -env=production; then
    echo "[entrypoint] Миграции применены успешно."
    exec ./main
  fi
  echo "[entrypoint] Попытка $attempt/$max не удалась (БД недоступна?). Повтор через 3с..."
  attempt=$((attempt + 1))
  sleep 3
done

echo "[entrypoint] Миграции не удалось применить за $max попыток — прерываю запуск."
exit 1
