// SPDX-FileCopyrightText: © 2023 OneEyeFPV oneeyefpv@gmail.com
// SPDX-License-Identifier: GPL-3.0-or-later
// SPDX-License-Identifier: FS-0.9-or-later

package config

import (
	"testing"

	"github.com/kaack/elrs-joystick-control/pkg/devices"
	"github.com/kaack/elrs-joystick-control/pkg/util"
)

func disconnectedGamepadConfig(id string) (*Config, *IOHolder) {
	deviceCtl := &devices.Controller{
		Gamepads: map[string]*devices.InputGamepad{
			id: {Id: id},
		},
	}
	controller := &Controller{deviceCtl: deviceCtl}
	config := &Config{Ctl: controller}
	input := &IOHolder{
		IO: &InputGamepad{
			Id:      "gamepad",
			Type:    "gamepad",
			Gamepad: GamepadT{Id: id},
		},
		Config: config,
		Ctl:    controller,
	}
	return config, input
}

func TestInputAxisUsesOutputDefaultWhenGamepadIsDisconnected(t *testing.T) {
	config, input := disconnectedGamepadConfig("test-pad")
	deadzone := util.RawValue(0)
	fallback := util.RawValue(-32768)

	axis := &InputAxis{
		Id:   "throttle",
		Type: "axis",
		Axis: AxisT{
			Input:         input,
			Number:        1,
			Deadzone:      &deadzone,
			OutputDefault: &fallback,
		},
	}

	_, value, _, nan := axis.Eval(config)
	if nan {
		t.Fatal("expected disconnected axis to return its configured fallback, not NaN")
	}
	if value != fallback {
		t.Fatalf("expected fallback %d, got %d", fallback, value)
	}
}

func TestInputButtonUsesInactiveValueWhenGamepadIsDisconnected(t *testing.T) {
	config, input := disconnectedGamepadConfig("test-pad")
	active := util.RawValue(32767)
	inactive := util.RawValue(-32768)

	button := &InputButton{
		Id:   "arm",
		Type: "button",
		Button: ButtonT{
			Input:         input,
			Number:        0,
			ActiveValue:   &active,
			InactiveValue: &inactive,
		},
	}

	_, value, _, nan := button.Eval(config)
	if nan {
		t.Fatal("expected disconnected button to return its inactive value, not NaN")
	}
	if value != inactive {
		t.Fatalf("expected inactive value %d, got %d", inactive, value)
	}
}

func TestInputAxisWithoutOutputDefaultPreservesNaNBehavior(t *testing.T) {
	config, input := disconnectedGamepadConfig("test-pad")
	deadzone := util.RawValue(0)

	axis := &InputAxis{
		Id:   "legacy-axis",
		Type: "axis",
		Axis: AxisT{
			Input:    input,
			Number:   1,
			Deadzone: &deadzone,
		},
	}

	_, _, _, nan := axis.Eval(config)
	if !nan {
		t.Fatal("expected axis without an output_default to preserve NaN behavior")
	}
}
