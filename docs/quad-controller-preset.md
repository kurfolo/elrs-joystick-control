# Quadcopter controller preset (Xbox / Mode 2)

This preset is an initial graph for the user's conventional X quadcopter. It uses the existing graph engine and CRSF channel conversion; it does not add a processing/filtering stage, so it does not add intentional control-loop latency.

## Channel mapping

| RC channel | Function | Xbox axis |
|---|---|---:|
| CH1 | Roll | 3 (right stick horizontal) |
| CH2 | Pitch | 4 (right stick vertical) |
| CH3 | Throttle | 1 (left stick vertical, inverted) |
| CH4 | Yaw | 0 (left stick horizontal) |

LT is axis 2. The preset compares LT against a configurable threshold (default 0). While LT is released, roll, pitch and yaw output raw 0, which maps to CRSF centre (992). Throttle is not gated by LT.

## Import

1. Open **Inputs Config**.
2. Expand the lower-left menu and select **Load from file**.
3. Load `xbox-one-elite-quad-mode2.json`.
4. Open the **Gamepad** node and select the connected Xbox One Elite device ID (replace the placeholder).
5. Open the **ELRS Transmitter** node and verify the serial port. The preset starts with `COM5`; change it if Windows assigned another port.
6. Turn on **Toggle values** and inspect the live values before applying the configuration.
7. Apply the configuration only with propellers removed and the flight controller disarmed.

## Calibration required before use

- Verify that axis 2 is negative when LT is released and positive when fully pressed. If the device reports the opposite range, change the LT threshold or invert the comparator logic.
- The LT threshold is a Number node set to 0. Move it to the midpoint of the observed released/pressed values if needed.
- Verify throttle direction. The preset inverts axis 1 because Xbox vertical axes commonly report negative when pushed up. If the live channel moves in the wrong direction, change the axis inversion.
- Verify roll and pitch direction against Betaflight's Receiver tab; toggle the relevant axis inversion if needed.
- The stick deadzone starts at 2500 raw units (about 7.6% of full scale). Tune it from the live values to remove drift without making the centre unnecessarily broad.
- Confirm Betaflight's channel map and endpoints. This preset assumes AETR-style order: Roll, Pitch, Throttle, Yaw.

## Known limitation

The current graph engine offers threshold comparison but no hysteresis node. The LT gate therefore uses a single threshold and may chatter if the trigger signal fluctuates around that point. A stateful hysteresis node is a planned follow-up; do not treat this first preset as flight-ready.

The app's own documentation marks the application experimental. Configure and verify Betaflight failsafe independently. Do not arm or test with propellers installed until every channel, direction, neutral point, throttle range, link-loss behavior and failsafe has been verified.
