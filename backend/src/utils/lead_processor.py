import re
from src.config import SCORING_RULES, SCORE_LEVELS, HIGH_VALUE_KEYWORDS, LOW_VALUE_KEYWORDS

class LeadProcessor:
    @staticmethod
    def calculate_score(job_data):
        """
        Calculates the AI Score based on job title and description.
        """
        score = 0
        text = (job_data.get('title', '') + " " + job_data.get('description', '')).lower()
        
        # Keyword scoring
        if "ai" in text: score += SCORING_RULES["AI"]
        if "automation" in text: score += SCORING_RULES["automation"]
        if "erp" in text: score += SCORING_RULES["ERP"]
        if "crm" in text: score += SCORING_RULES["CRM"]
        if "healthcare" in text or "emr" in text: score += SCORING_RULES["healthcare"]
        if "dashboard" in text: score += SCORING_RULES["dashboard"]
        
        # Long-term project check
        if any(word in text for word in ["long-term", "6 months", "1 year", "ongoing"]):
            score += SCORING_RULES["long-term"]
            
        # Budget scoring
        budget = job_data.get('budget_value', 0)
        if budget >= SCORING_RULES["budget_threshold"]:
            score += SCORING_RULES["budget_bonus"]
            
        return min(score, 100)

    @staticmethod
    def get_category(score):
        """
        Returns the category based on the score.
        """
        for label, (min_s, max_s) in SCORE_LEVELS.items():
            if min_s <= score <= max_s:
                return label
        return "Low"

    @staticmethod
    def filter_lead(job_data):
        """
        Returns True if the lead is not explicitly low value.
        """
        text = (job_data.get('title', '') + " " + job_data.get('description', '')).lower()
        if any(word in text for word in LOW_VALUE_KEYWORDS):
            return False
        return True

    @staticmethod
    def determine_urgency(job_data):
        """
        Simple logic to determine urgency based on keywords.
        """
        text = (job_data.get('title', '') + " " + job_data.get('description', '')).lower()
        if any(word in text for word in ["urgent", "immediate", "asap", "starting now"]):
            return "High"
        return "Normal"
