import os
import requests
import smtplib
from email.mime.text import MIMEText
from src.config import NOTIFICATION_THRESHOLD_BUDGET

class Notifier:
    @staticmethod
    def send_telegram(message):
        token = os.getenv("TELEGRAM_BOT_TOKEN")
        chat_id = os.getenv("TELEGRAM_CHAT_ID")
        if not token or not chat_id: return
        
        url = f"https://api.telegram.org/bot{token}/sendMessage"
        try:
            requests.post(url, json={"chat_id": chat_id, "text": message, "parse_mode": "Markdown"})
        except Exception as e:
            print(f"Telegram notification failed: {e}")

    @staticmethod
    def send_slack(message):
        webhook_url = os.getenv("SLACK_WEBHOOK_URL")
        if not webhook_url: return
        
        try:
            requests.post(webhook_url, json={"text": message})
        except Exception as e:
            print(f"Slack notification failed: {e}")

    @staticmethod
    def send_email(subject, body):
        sender = os.getenv("GMAIL_USER")
        password = os.getenv("GMAIL_APP_PASSWORD")
        recipient = os.getenv("NOTIFICATION_EMAIL")
        if not sender or not password or not recipient: return
        
        msg = MIMEText(body)
        msg['Subject'] = subject
        msg['From'] = sender
        msg['To'] = recipient
        
        try:
            with smtplib.SMTP_SSL('smtp.gmail.com', 465) as server:
                server.login(sender, password)
                server.send_message(msg)
        except Exception as e:
            print(f"Email notification failed: {e}")

    @classmethod
    def notify_high_value(cls, lead):
        if lead.get('ai_score', 0) >= 80 or lead.get('budget_value', 0) >= NOTIFICATION_THRESHOLD_BUDGET:
            msg = f"🚀 *High Value Lead Found!*\n\n" \
                  f"*Title:* {lead['title']}\n" \
                  f"*Platform:* {lead['platform']}\n" \
                  f"*Score:* {lead['ai_score']}\n" \
                  f"*Budget:* {lead.get('budget_value', 'N/A')}\n" \
                  f"*URL:* {lead['url']}"
            
            cls.send_telegram(msg)
            cls.send_slack(msg)
            cls.send_email("High Value Lead Found", msg)
            print(f"Notifications sent for high-value lead: {lead['title']}")
            return True
        return False
