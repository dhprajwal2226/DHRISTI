import re
from pydantic import BaseModel

class ExtractedEntity(BaseModel):
    type: str
    label: str
    confidence: float

class CDRRecord(BaseModel):
    caller: str
    receiver: str
    timestamp: str
    duration: int
    cell_tower: str

class FinancialRecord(BaseModel):
    from_account: str
    to_account: str
    amount: float
    timestamp: str
    ifsc: str

class EntityExtractor:
    def extract_from_text(self, text: str) -> list[ExtractedEntity]:
        entities = []
        
        # Phone
        phone_matches = re.findall(r'(\+91[\-\s]?\d{10}|\d{10})', text)
        for pm in phone_matches:
            entities.append(ExtractedEntity(type="PHONE", label=pm, confidence=0.9))
            
        # Vehicle (AA-00-AA-0000)
        vehicle_matches = re.findall(r'[A-Z]{2}[-\s]?\d{2}[-\s]?[A-Z]{1,2}[-\s]?\d{4}', text)
        for vm in vehicle_matches:
            entities.append(ExtractedEntity(type="VEHICLE", label=vm, confidence=0.95))
            
        # Bank Account (Simplistic)
        bank_matches = re.findall(r'\b\d{9,18}\b', text)
        for bm in bank_matches:
            if len(bm) > 10:
                entities.append(ExtractedEntity(type="BANK_ACCOUNT", label=bm, confidence=0.7))

        # Names (Capitalized Words > 2)
        name_matches = re.findall(r'\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+\b', text)
        for nm in name_matches:
            entities.append(ExtractedEntity(type="PERSON", label=nm, confidence=0.8))

        return entities

    def parse_cdr_csv(self, csv_content: str) -> list[CDRRecord]:
        records = []
        lines = csv_content.strip().split('\n')
        # Skip header if present
        if len(lines) > 0 and 'caller' in lines[0].lower():
            lines = lines[1:]
        for line in lines:
            parts = line.split(',')
            if len(parts) >= 5:
                records.append(CDRRecord(
                    caller=parts[0].strip(),
                    receiver=parts[1].strip(),
                    timestamp=parts[2].strip(),
                    duration=int(parts[3].strip() or 0),
                    cell_tower=parts[4].strip()
                ))
        return records

    def parse_financial_csv(self, csv_content: str) -> list[FinancialRecord]:
        records = []
        lines = csv_content.strip().split('\n')
        if len(lines) > 0 and 'amount' in lines[0].lower():
            lines = lines[1:]
        for line in lines:
            parts = line.split(',')
            if len(parts) >= 5:
                records.append(FinancialRecord(
                    from_account=parts[0].strip(),
                    to_account=parts[1].strip(),
                    amount=float(parts[2].strip() or 0.0),
                    timestamp=parts[3].strip(),
                    ifsc=parts[4].strip()
                ))
        return records
