"""
Content for the public UHAI website.

Every statement here is taken from UHAI's own documents in /Docs:
  [deck]     Investor_Pitch_Deck _ Uhai Life Sciences.pptx (2025)
  [elevator] Elevator_Pitch_Uhai Life Sciences.pptx
  [toc]      Theory_of_Change_ Uhai Life Sciences.pptx
  [onepager] UHAI 2024+Startup+One-Pager.pdf
  [equity]   Uhai Pitch Deck to Equity.pdf
  [consort]  Uhai -  Consortium Presentation 26032025.pptx
Figures are organisation-reported and are labelled that way on the site.
Edit this file, not the templates, to change wording.
"""

import os


# ==================================================
# PHOTOGRAPHS (captions are neutral: no names, dates or places)
# ==================================================

PHOTOS = {
    "donor-chair": {
        "w": 960, "h": 1280, "focus": "50% 45%",
        "alt": "A blood donor reclining in a donation chair gives a peace sign while a companion stands beside her.",
        "caption": "A donor during a UHAI blood drive.",
    },
    "drive-banner": {
        "w": 960, "h": 540, "focus": "50% 50%",
        "alt": "Two volunteers hold up a UHAI banner reading 'Blood Donation Drive – I Saved a Life'.",
        "caption": "Setting up for a UHAI blood donation drive.",
    },
    "donor-registration": {
        "w": 960, "h": 1280, "focus": "55% 40%",
        "alt": "A smiling donor sits at a registration table while a person in a white coat prepares him.",
        "caption": "Donor registration and screening at a blood drive.",
    },
    "team-group": {
        "w": 1600, "h": 1200, "focus": "50% 45%",
        "alt": "A group of about twenty people, students and health workers, stand together outdoors.",
        "caption": "Volunteers and partners at a UHAI activity.",
    },
    "event-tablet": {
        "w": 960, "h": 920, "focus": "50% 45%",
        "alt": "A hand writes 'UHAI Life Sciences' with a stylus on a tablet.",
        "caption": "UHAI at an outreach event.",
    },
}

GALLERY = ["drive-banner", "donor-registration", "team-group", "event-tablet", "donor-chair"]

# Full-screen photo behind the home-page hero. Use a wide photo (at least
# 1600 px across); add it to PHOTOS above with -sm and -xs sizes, then name it here.
HERO_PHOTO = "team-group"


# ==================================================
# FACTS
# ==================================================

TAGLINE = "Vein to Vein Blood Supply Chain Strengthening"

FOUNDED = "2023"                       # [elevator]
LOCATION = "Eldoret, Kenya"            # [onepager] where UHAI is based; the work is not limited to it

PURPOSE = (
    "To strengthen the WHO health-system building blocks by improving the blood and blood products supply "
    "chain: access, processing and distribution. We address the systemic inefficiencies in blood donation "
    "and distribution so that healthcare is delivered fairly."
)  # [equity] "Our purpose"

VISION = (
    "A public health system with an adequate amount of safe blood and blood products, distributed "
    "objectively and consistently to all critical patients in need."
)  # [equity] "Our vision"

# Where UHAI is heading [equity] vision, blood drives and approach slides
HEADING = {
    "title": "A health system where every patient in need gets safe blood",
    "goals": [
        ("Enough safe blood",
         "A public health system with an adequate amount of safe blood and blood products."),
        ("Fair, consistent distribution",
         "Blood distributed objectively and consistently to every critical patient in need, without bias."),
        ("Towards 10,000 pints",
         "Growing our blood drives from 1,200+ pints collected in the past year towards 10,000 pints."),
        ("Beyond one city",
         "Expanding with university partners, including the University of Nairobi, AMREF University "
         "and the University of Rwanda."),
    ],
}

# National context, as cited in UHAI's deck
NATIONAL_TARGET_PINTS = 500_000        # [deck] "Kenya targets 500,000 pints of blood ..."
NATIONAL_DONATED_PINTS = 150_000       # [deck] "... against 150,000 donated annually."

AUDITOR_FINDINGS = [                   # [deck] 2022 Auditor General report
    ("No inventory system", "There was no inventory system for managing blood and blood products efficiently."),
    ("Too few donors kept", "Mobilisation, recruitment and retention of blood donors was inadequate."),
    ("Targets missed", "The national blood service could not meet its own blood-collection targets."),
    ("Storage and transport", "Blood and blood products were not reliably stored and transported."),
]

AFFECTED = [                           # [deck]
    "People undergoing cancer treatment",
    "People living with blood disorders such as sickle cell disease",
    "Trauma patients, including road-traffic injuries",
    "Patients scheduled for surgery",
]

# The Three Blood Supply Chain Pillars [equity] problem and approach, [consort] Uhai pillars
PILLARS_TITLE = "The Three Blood Supply Chain Pillars"

PILLARS = [
    {
        "key": "access", "title": "Access",
        "problem": "Patients with chronic diseases such as cancer and blood disorders cannot get enough blood.",
        "summary": "More donors, who come back, at a lower cost per drive.",
        "activities": [
            "Blood drives at a fraction of the usual cost: as low as US$250, against the usual US$500–3,000",
            "Behavioural incentives that keep donors coming back: donor education and appreciation",
            "Predicting how much blood each drive will collect, so drives are planned where they are needed",
            "Targeted messages to previous donors about upcoming drives",
        ],
        "outcome": "A recurrent pool of donors and enough blood collected at every drive.",
    },
    {
        "key": "processing", "title": "Processing",
        "problem": "Inefficient screening and storage limit how much donated blood can be used.",
        "summary": "Screening, product separation and storage that keep blood safe and usable.",
        "activities": [
            "Training staff and student volunteers in screening, product separation and storage",
            "Monitoring the temperature of blood during storage and transport",
            "An AI-enabled app that keeps processing efficient",
        ],
        "outcome": "Safe, stable blood and blood products, and fewer units wasted.",
    },
    {
        "key": "distribution", "title": "Distribution",
        "problem": "Uneven distribution leaves some patients without blood and lets bias decide who gets it.",
        "summary": "Knowing what is available, and sharing it objectively.",
        "activities": [
            "One consolidated record of the blood available, and a standard inventory of blood products",
            "Objective distribution, with blood ring-fenced for the patients who need it most",
            "Tracking what each hospital orders, what it receives and the deficit",
        ],
        "outcome": "Fair, timely transfusions, with less human interference and bias in who receives blood.",
    },
]

# Organisation-reported results [deck, slides 4–7]
# key picks the picture drawn for each figure (impact_visual in templates/site/_macros.html)
IMPACT = [
    {"key": "drives", "value": "35+", "label": "blood drives run", "n": 35, "split": (20, 15),
     "context": "More than 20 outdoor and 15 in-house drives, with blood bank partners."},
    {"key": "pints", "value": "3,000+", "label": "pints of blood raised", "n": 3000, "patients": 12000,
     "context": "Cumulative. UHAI estimates this has supported about 12,000 patients."},
    {"key": "recurring", "value": "30%", "label": "more recurring donors", "pct": 30,
     "context": "Increase in donors who return, as measured by UHAI."},
    {"key": "waste", "value": "20%", "label": "less blood wasted", "pct": 20,
     "context": "Reduction in blood wastage, as measured by UHAI."},
    {"key": "cost", "value": "US$250", "label": "cost per blood drive", "now": 250, "before": 1000,
     "context": "Down from more than US$1,000 per drive."},
]

MILESTONES_2030 = [                    # [onepager]
    "Complete the mobile application",
    "Onboard donors, patients and hospitals",
    "Embed the mobile application in blood banks",
    "Increase blood drives and donated quantities",
    "Objective distribution of blood to patients",
]

ACHIEVED = [                           # [deck]
    "Developed a working predictive-model algorithm",
    "Determined the number of target blood-drive sites",
    "Served oncology patients at Moi Teaching and Referral Hospital (MTRH)",
    "Served people with sickle cell disease and haemophilia through AMPATH",
    "Media coverage on Citizen TV, K24 TV and Nation TV, including World Sickle Cell Day 2025",
]

PARTNERS = [                           # [deck] "Uhai partners with:"
    ("Government", "National and county government"),
    ("Blood services", "Kenya Tissue and Transplant Services (blood banks)"),
    ("Hospitals", "Public and private hospitals, including MTRH"),
    ("Research", "AMPATH and Innovative Hematology"),
    ("Professional bodies", "Oncology Nurses Chapter"),
    ("Education", "Colleges and universities"),
    ("Business", "Bakeries, beverage and events companies"),
]

# Scrolling band under the home-page hero: organisations UHAI works with [deck]
PARTNER_NAMES = [
    "Eldoret Regional Blood Transfusion Centre",
    "Moi Teaching and Referral Hospital",
    "AMPATH",
    "Kenya Tissue and Transplant Services",
    "Innovative Hematology",
    "Oncology Nurses Chapter",
]

SDGS = [                               # [deck] [onepager]
    ("3", "Good health and well-being"),
    ("10", "Reduced inequalities"),
    ("17", "Partnerships for the goals"),
]

COMMUNITY_SIZE = "500"                 # [elevator] "a community of 500 multidisciplinary health professionals and students"

# <unclear> The one-pager (2024) and the investor deck (2025) list different
# teams and titles. The newer deck is used here; confirm before publishing.
TEAM = [                               # [deck, slide 9]
    {"name": "Gerald Lwande", "role": "Executive Director",
     "bio": "Has worked in clinical laboratories in Kenya and Finland where blood was screened and stored before "
            "transfusion. Studied biomedical sciences and information technology."},
    {"name": "Prof. Innocent Edagha", "role": "Research scientist",
     "bio": "Clinical and research experience in Nigeria and the United States, including platforms for sharing "
            "blood products and organs."},
    {"name": "Dr. Samuel Mbunya", "role": "Advocacy",
     "bio": "Advocacy expert on blood and blood disorders, with over 10 years of experience."},
    {"name": "Benjamin Mogusu", "role": "Medical student",
     "bio": "Sixth-year medical student, student leader and team leader at Equity Leadership Scholars."},
    {"name": "Mary Jerop", "role": "Medical student",
     "bio": "Fourth-year medical student involved in reproductive-health campaigns."},
]


# ==================================================
# FAQS (question, answer)
# ==================================================

FAQS = [
    ("About UHAI", [
        ("What is UHAI Life Sciences?",
         f"A social enterprise founded in {FOUNDED} and based in {LOCATION}. It strengthens the blood supply chain "
         "through three pillars: access (donors and blood drives), processing (screening, separation and storage) "
         "and distribution (getting blood objectively to the patients who need it)."),
        ("What does “Uhai” mean?",
         "“Uhai” is the Swahili word for life. The organisation's slogan is “Uhai, I saved a life.”"),
        ("Who does UHAI help?",
         "Patients in critical or chronic need of transfusion: people being treated for cancer or blood disorders, "
         "trauma patients such as road-accident victims, and people scheduled for surgery. Donors and volunteers "
         "benefit too, through awareness and recognition."),
        ("How is UHAI funded?",
         "Through a mix of grants, crowd-sourced donations and earned income, such as merchandise sales "
         "(polo shirts and wristbands)."),
    ]),
    ("Blood donation and blood drives", [
        ("Where are UHAI's blood drives held?",
         "UHAI runs drives with blood banks, both at the blood bank (in-house) and at outdoor sites such as "
         "colleges, universities and community venues. Drives started in Eldoret and are expanding to universities "
         "in Nairobi and Rwanda."),
        ("Who can donate blood?",
         "Eligibility is set by Kenya's blood transfusion service and is checked at screening before every "
         "donation. Staff at the drive or the blood bank can answer questions about your eligibility."),
        ("Do donors get anything for donating?",
         "UHAI is building non-monetary recognition, including digital medals, to thank donors and encourage them "
         "to return. Drives are also run as social events."),
    ]),
    ("Technology and predictive modelling", [
        ("What does UHAI's predictive model do?",
         "It estimates the volume of blood a drive is likely to collect, so drives can be planned and targeted. "
         "UHAI reports having a working algorithm."),
    ]),
    ("Blood supply-chain management", [
        ("Why does Kenya run short of blood?",
         "Kenya targets 500,000 pints of blood a year but collects about 150,000. A 2022 Auditor General report "
         "found no inventory system for blood, weak donor recruitment and retention, missed collection "
         "targets, and problems with storage and transport."),
        ("How does UHAI reduce wastage?",
         "By planning drives around predicted need, monitoring storage temperature, and keeping a consolidated record "
         "of available blood so units are used before they expire. UHAI reports a 20% reduction in wastage."),
    ]),
    ("Partnerships and engagement", [
        ("Who does UHAI work with?",
         "Government, blood banks, hospitals such as MTRH, research institutions such as AMPATH, professional bodies "
         "such as the Oncology Nurses Chapter, universities and local businesses."),
        ("How can my organisation partner with UHAI?",
         "Drives offer businesses in healthcare and allied industries, such as insurance, banking and sports, a chance "
         "to engage the public. UHAI is also seeking partners for a pilot in Western Kenya. Use the contact form to "
         "start a conversation."),
        ("Can I volunteer?",
         "Yes. Volunteers, including health workers, students and entertainers, are central to UHAI's drives. "
         "Send us a message through the contact form and choose “Volunteering”."),
    ]),
]


# ==================================================
# SOCIAL MEDIA (footer "Follow Uhai" and the contact page)
# ==================================================

SOCIAL = [
    {"key": "instagram", "name": "Instagram", "handle": "@uhai.life",
     "url": "https://www.instagram.com/uhai.life/",
     "text": "Follow our updates, events and community activities at @uhai.life"},
    {"key": "linkedin", "name": "LinkedIn", "handle": "Uhai Life Sciences",
     "url": "https://ke.linkedin.com/company/uhai-life",
     "text": "Connect with Uhai Life Sciences and follow our company milestones"},
    {"key": "x", "name": "X", "handle": "@uhai_lifeke",
     "url": "https://x.com/uhai_lifeke",
     "text": "Read our latest announcements at @uhai_lifeke"},
]


# ==================================================
# CONTACT (only shown when configured; never invented)
# ==================================================

def contact_details():
    """Verified contact channels, read from environment variables. Social links live in SOCIAL."""
    channels = [
        ("Email", os.environ.get("UHAI_CONTACT_EMAIL"), "mailto:"),
        ("Phone", os.environ.get("UHAI_CONTACT_PHONE"), "tel:"),
    ]
    return [
        {"label": label, "value": value, "href": prefix + value}
        for label, value, prefix in channels if value
    ]


CONTACT_REASONS = [
    "Partnership or sponsorship",
    "Hosting a blood drive",
    "Volunteering",
    "Donating blood",
    "Media enquiry",
    "Dashboard or data",
    "Something else",
]
