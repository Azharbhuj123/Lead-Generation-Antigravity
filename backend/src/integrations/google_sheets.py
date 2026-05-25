import os
from google.oauth2.service_account import Credentials
from googleapiclient.discovery import build
from src.config import GOOGLE_SHEET_ID, GOOGLE_SHEET_NAME


class GoogleSheets:
    def __init__(self, sheet_id: str | None = None):
        self.creds_path = 'service_account.json'
        self.scopes = ['https://www.googleapis.com/auth/spreadsheets']
        self.service = None
        self.sheet_id = sheet_id or GOOGLE_SHEET_ID
        
        if os.path.exists(self.creds_path):
            self.creds = Credentials.from_service_account_file(self.creds_path, scopes=self.scopes)
            self.service = build('sheets', 'v4', credentials=self.creds)
        else:
            print("Warning: service_account.json not found. Google Sheets integration disabled.")

    def append_leads(self, leads):
        if not self.service or not self.sheet_id:
            return

        values = []
        for lead in leads:
            values.append([
                lead.get('date_added'),
                lead.get('platform'),
                lead.get('title'),
                lead.get('budget_value', 'N/A'),
                lead.get('country', 'Remote'),
                lead.get('ai_score'),
                lead.get('category'),
                lead.get('urgency'),
                lead.get('description')[:200] + "...",
                lead.get('skills'),
                lead.get('url'),
                "New", # Status
                "No",  # Proposal Sent
                "",    # Follow-up
                ""     # Notes
            ])

        body = {'values': values}
        range_name = f"{GOOGLE_SHEET_NAME}!A2"
        
        try:
            self.service.spreadsheets().values().append(
                spreadsheetId=self.sheet_id,
                range=range_name,
                valueInputOption='USER_ENTERED',
                body=body
            ).execute()
            print(f"Successfully appended {len(leads)} leads to Google Sheets.")
        except Exception as e:
            print(f"Error appending to Google Sheets: {e}")
