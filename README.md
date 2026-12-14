# NeuroSync

Stroke rehabilitation and recovery tracking platform rebuilt as a React, TypeScript, Vite, and Tailwind CSS web application.

## Core Capabilities

- **Patient Recovery Dashboard**: Composite Recovery Index (`0–100`) using proportional domain scoring across Motor (FMA-UE), Balance & Mobility (Berg + daily mobility), Daily Living (Barthel Index), and Cognitive/Focus, with partial-data weight re-normalization, 7-day rehab consistency, and Range of Motion progress charts.
- **Guided Motion & Photo ROM Tracking**: Live webcam preview and interactive kinematic pose rig implementing moving-average angle smoothing, `RepCounter` state machine (`DOWN -> UP -> HOLD -> RETURN`), torso-lean compensation detection (`> 25°`), smoothness scoring, Web Speech voice cues, and a local 3-point Photo ROM caliper.
- **Daily Wellness Check-Ins & History**: Track sleep hours, medication adherence, mobility, pain, fatigue, spasticity, mood/focus, and assistance level with automatic safety alert generation for pain/spasticity `>= 8` or score drops.
- **Standardized Clinical Assessments**: Full Barthel Index (10 items, MCID 10), Berg Balance Scale (14 items, MCID 5), and Fugl-Meyer Upper Extremity (33 items, MCID 5) step-by-step wizards with local draft saving and baseline comparison.
- **Doctor Reports & Clinical Exports**: Store physician summaries, verify vitals (BP, blood sugar, cholesterol, NIHSS), chart blood pressure trends, export JSON health records, and print formatted clinical summaries.
- **Therapist & Caregiver Portals**: 6-character invite code linking (`NS4829` in demo data), shared recovery monitoring, alert acknowledgment, clinical notes, and therapist exercise prescriptions.

## Development

```bash
npm install
npm run dev
```

Runs the development server on `http://0.0.0.0:3000`.
