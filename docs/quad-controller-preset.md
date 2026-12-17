# Xbox Mode 2 quadcopter setup

The repository now includes a guided **Quadcopter Setup** page in the web application. It creates a graph configuration using the existing input nodes and CRSF output path.

## Guided setup

1. Start the backend and web application, then connect the Xbox controller and BetaFPV Micro TX.
2. Open **Quadcopter Setup** from the app menu.
3. Refresh devices. Select the Xbox controller and confirm the transmitter's serial port. If the transmitter is not detected, enter the COM port manually.
4. Check the axis assignments and inversion settings. The initial Mode 2 mapping follows the axis numbers identified on the Xbox One Elite controller:
   - CH1 Roll: axis 3 (right stick horizontal)
   - CH2 Pitch: axis 4 (right stick vertical)
   - CH3 Throttle: axis 1 (left stick vertical, inverted by default)
   - CH4 Yaw: axis 0 (left stick horizontal)
   - LT enable: axis 2
5. Set the deadzone for roll, pitch and yaw. The initial value is 2500 raw units.
6. Press **Apply configuration and open graph**. The app asks for confirmation because this replaces the saved Inputs Config graph in the current browser.
7. In the graph, enable **Toggle values** to inspect live node values. Open the Xbox Gamepad node to inspect live axes if needed.
8. Check the Receiver tab in Betaflight with propellers removed and the quad disarmed.

## Signal logic

LT uses two thresholds and a sticky switch to implement hysteresis. With the default polarity, it activates above +4000 raw units and deactivates below -4000. Between those values it retains its previous state. On startup, the initial state is inactive. When LT is inactive, roll, pitch and yaw are forced to raw zero, which maps to the CRSF centre value (992). Throttle is independent of LT.

The axis node's built-in deadzone rescales values outside the deadzone; no additional smoothing filter is inserted into the control path.

## Calibration and safety

- Verify the LT raw values while released and fully pressed. With the default polarity, the preset activates above +4000 and releases below -4000. If the sign is reversed, enable **Inverti LT** in the guided page.
- Keep the activation threshold greater than the release threshold. The guided page checks this ordering and validates that all thresholds and deadzones are integers in the supported raw-value range.
- Verify throttle direction and the roll/pitch/yaw directions in Betaflight's Receiver tab. Change inversion settings if necessary.
- Confirm the Betaflight channel map. The preset assumes CH1–CH4 are Roll, Pitch, Throttle, Yaw.
- Configure and test Betaflight failsafe independently. A PC/controller disconnection and a transmitter serial failure must not result in continued uncontrolled output.
- Do not install propellers until channel direction, endpoints, neutral positions, arming behavior and failsafe have been tested.

The application itself is experimental. The setup page does not certify the system as flight-ready.
