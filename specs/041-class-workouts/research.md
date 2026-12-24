# Research: 041 class workouts

## R1 Calories: MET table

2024 Adult Compendium of Physical Activities (https://pacompendium.com/conditioning-exercise): Zumba group class 6.5,
Zumba home video 5.5, aerobic general 7.3, low impact 4.8, high impact 8.0, power yoga 4.0, vinyasa 2.7, hatha high
intensity 8.0, vigorous circuit 7.5, HIIT moderate 7.0, HIIT vigorous 11.0. CrossFit has no own code; the circuit/HIIT
codes stand in. kcal ≈ MET × kg × hours. Decision: store as the entry's rate snapshot (60 : MET × kg) so `caloriesFor`
and the AI adjustment path need no change.

## R2 Intensity minutes

Garmin counts moderate minutes once and vigorous minutes twice toward a weekly 150, matching WHO's 150 moderate / 75
vigorous guidance. We use the member's own rating (Easy 0, Moderate 1, Hard 2) because there is no heart rate.

## R3 Speech

Web Speech `SpeechRecognition` is in Chrome and in Safari from 14.1 (macOS) / 14.5 (iOS), prefixed as
`webkitSpeechRecognition`; Firefox has it off (caniuse "speech-recognition"). Audio is processed by the browser's own
engine. Decision: use it where present, otherwise the same sheet offers a text box where the phone keyboard's dictation
works. Parsing is ours, pure and English-only; nothing is saved without **Save**. No library.

## R4 Read back

`speechSynthesis` is broadly available; off by default because the main situation is a gym or a class.
