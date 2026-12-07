"""Erfundene Antworten der Datenquellen (aus Trendwerk 2 übernommen)."""
FORM4 = """<?xml version="1.0"?>
<ownershipDocument>
  <issuer><issuerTradingSymbol>AAA</issuerTradingSymbol></issuer>
  <reportingOwner>
    <reportingOwnerId><rptOwnerName>Muster Petra</rptOwnerName></reportingOwnerId>
    <reportingOwnerRelationship><isDirector>0</isDirector><isOfficer>1</isOfficer><officerTitle>Chief Financial Officer</officerTitle></reportingOwnerRelationship>
  </reportingOwner>
  <nonDerivativeTable>
    <nonDerivativeTransaction>
      <transactionDate><value>2026-03-02</value></transactionDate>
      <transactionCoding><transactionCode>P</transactionCode></transactionCoding>
      <transactionAmounts><transactionShares><value>1000</value></transactionShares><transactionPricePerShare><value>50.5</value></transactionPricePerShare>
        <transactionAcquiredDisposedCode><value>A</value></transactionAcquiredDisposedCode></transactionAmounts>
      <postTransactionAmounts><sharesOwnedFollowingTransaction><value>12000</value></sharesOwnedFollowingTransaction></postTransactionAmounts>
    </nonDerivativeTransaction>
    <nonDerivativeTransaction>
      <transactionDate><value>2026-03-03</value></transactionDate>
      <transactionCoding><transactionCode>S</transactionCode></transactionCoding>
      <transactionAmounts><transactionShares><value>200</value></transactionShares><transactionPricePerShare><value>52</value></transactionPricePerShare></transactionAmounts>
    </nonDerivativeTransaction>
    <nonDerivativeTransaction>
      <transactionDate><value>2026-03-03</value></transactionDate>
      <transactionCoding><transactionCode>F</transactionCode></transactionCoding>
      <transactionAmounts><transactionShares><value>50</value></transactionShares><transactionPricePerShare><value>52</value></transactionPricePerShare></transactionAmounts>
    </nonDerivativeTransaction>
  </nonDerivativeTable>
</ownershipDocument>"""
PM_SUCHE = {'events': [{'title': 'Erfundener Zinsentscheid', 'closed': False, 'endDate': '2026-03-18T00:00:00Z', 'markets': [
    {'question': 'Senkt die erfundene Notenbank?', 'slug': 'senkt-erfundene-notenbank', 'outcomes': '["Yes","No"]', 'outcomePrices': '["0.30","0.70"]',
     'volumeNum': 500000, 'liquidityNum': 40000, 'closed': False, 'active': True},
    {'question': 'Zu wenig Liquidität?', 'slug': 'zu-wenig', 'outcomes': '["Yes","No"]', 'outcomePrices': '["0.5","0.5"]', 'volumeNum': 9, 'liquidityNum': 10},
    {'question': 'Schon geschlossen?', 'slug': 'zu', 'outcomes': '["Yes","No"]', 'outcomePrices': '["1","0"]', 'volumeNum': 9e6, 'liquidityNum': 9e6, 'closed': True}]}]}
FRED_CSV = 'observation_date,T10Y2Y\n2026-03-05,0.12\n2026-03-06,0.05\n2026-03-09,.\n2026-03-10,-0.03\n'
