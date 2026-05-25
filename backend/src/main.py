import asyncio
import time

import schedule

from src.utils.async_runner import ensure_windows_proactor_policy
from src.workflow import run_workflow

ensure_windows_proactor_policy()


def job():
    asyncio.run(run_workflow())


if __name__ == "__main__":
    job()

    schedule.every(60).minutes.do(job)

    print("Scheduler started. Running every 60 minutes...")
    while True:
        schedule.run_pending()
        time.sleep(1)
