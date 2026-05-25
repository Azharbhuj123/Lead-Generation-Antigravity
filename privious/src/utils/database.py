import sqlite3
from src.config import DATABASE_PATH

class Database:
    def __init__(self):
        self.conn = sqlite3.connect(DATABASE_PATH)
        self.create_table()

    def create_table(self):
        cursor = self.conn.cursor()
        cursor.execute('''
            CREATE TABLE IF NOT EXISTS leads (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                url TEXT UNIQUE,
                title TEXT,
                platform TEXT,
                date_added TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        ''')
        self.conn.commit()

    def is_duplicate(self, url, title):
        cursor = self.conn.cursor()
        # Check by URL first
        cursor.execute('SELECT id FROM leads WHERE url = ?', (url,))
        if cursor.fetchone():
            return True
        # Then check by Title (optional, but requested)
        cursor.execute('SELECT id FROM leads WHERE title = ?', (title,))
        if cursor.fetchone():
            return True
        return False

    def add_lead(self, url, title, platform):
        cursor = self.conn.cursor()
        try:
            cursor.execute('INSERT INTO leads (url, title, platform) VALUES (?, ?, ?)', (url, title, platform))
            self.conn.commit()
            return True
        except sqlite3.IntegrityError:
            return False

    def close(self):
        self.conn.close()
