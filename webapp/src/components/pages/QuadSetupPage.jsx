// SPDX-FileCopyrightText: © 2026 ChatGPT
// SPDX-License-Identifier: GPL-3.0-or-later
// SPDX-License-Identifier: FS-0.9-or-later

import React, {useCallback, useEffect, useMemo, useState} from "react";
import TuneIcon from "@mui/icons-material/Tune";
import {
    Alert, Box, Button, Card, Checkbox, FormControlLabel, MenuItem,
    Stack, TextField, Typography
} from "@mui/material";
import {getGamepads, getTransmitters} from "../../misc/server";
import {showError} from "../../misc/notifications";
import {storageSet} from "../../misc/storage";
import {InputsConfigKey} from "./inputs_config/misc/constants";

const AXIS_OPTIONS = [0, 1, 2, 3, 4, 5].map(value => ({value, label: `Axis ${value}`}));
const BUTTON_OPTIONS = Array.from({length: 16}, (_, value) => ({value, label: `Button ${value}`}));

function validateSettings(settings) {
    const axes = [settings.rollAxis, settings.pitchAxis, settings.throttleAxis, settings.yawAxis, settings.ltAxis];
    if (new Set(axes).size !== axes.length) {
        return "Ogni comando deve usare un asse distinto: controlla Roll, Pitch, Throttle, Yaw e LT.";
    }
    if (!Number.isInteger(settings.armButton) || settings.armButton < 0 || settings.armButton > 15) {
        return "Seleziona un indice pulsante ARM valido (0–15).";
    }

    for (const [label, value] of [
        ["Deadzone Roll", settings.rollDeadzone],
        ["Deadzone Pitch", settings.pitchDeadzone],
        ["Deadzone Yaw", settings.yawDeadzone]
    ]) {
        if (!Number.isInteger(value) || value < 0 || value > 32767) {
            return `${label}: inserisci un intero tra 0 e 32767.`;
        }
    }

    for (const [label, value] of [
        ["Attivazione LT", settings.ltPressThreshold],
        ["Rilascio LT", settings.ltReleaseThreshold]
    ]) {
        if (!Number.isInteger(value) || value < -32768 || value > 32767) {
            return `${label}: inserisci un intero tra -32768 e 32767.`;
        }
    }

    if (settings.ltPressThreshold <= settings.ltReleaseThreshold) {
        return "La soglia di attivazione LT deve essere maggiore della soglia di rilascio per mantenere l'isteresi.";
    }

    return "";
}

function makeGraph(settings) {
    const nodes = [];
    const edges = [];
    const addNode = (id, type, label, x, y, fields = {}) => {
        nodes.push({id, type, position: {x, y}, data: {label, ...fields}});
    };
    const addEdge = (id, source, target, targetHandle = "in1") => {
        edges.push({id, source, target, sourceHandle: "out1", targetHandle, type: "rm"});
    };

    addNode("gamepad", "gamepad", "Xbox controller", 420, 40, {
        name: settings.gamepadName,
        id: settings.gamepadId
    });

    const axes = [
        ["yaw", "Yaw", settings.yawAxis, settings.yawDeadzone, settings.yawInvert, 50, 0],
        ["throttle", "Throttle", settings.throttleAxis, 0, settings.throttleInvert, 300, -32768],
        ["lt", "LT enable", settings.ltAxis, 0, settings.ltInvert, 550, -32768],
        ["roll", "Roll", settings.rollAxis, settings.rollDeadzone, settings.rollInvert, 800, 0],
        ["pitch", "Pitch", settings.pitchAxis, settings.pitchDeadzone, settings.pitchInvert, 1050, 0]
    ];
    for (const [key, label, number, deadzone, invert, x, outputDefault] of axes) {
        addNode(`axis-${key}`, "axis", `${label} · axis ${number}`, x, 260, {
            number,
            deadzone,
            output_invert: String(Boolean(invert)),
            output_default: outputDefault
        });
        addEdge(`e-gamepad-${key}`, "gamepad", `axis-${key}`);
    }

    addNode("button-arm", "button", `ARM · button ${settings.armButton}`, 1320, 260, {
        number: settings.armButton,
        active_value: 32767,
        inactive_value: -32768
    });
    addEdge("e-gamepad-arm", "gamepad", "button-arm");

    addNode("lt-press-threshold", "number", "LT activation threshold", 430, 430, {output: settings.ltPressThreshold});
    addNode("lt-release-threshold", "number", "LT release threshold", 690, 430, {output: settings.ltReleaseThreshold});
    addNode("lt-press-compare", "gt", "LT above activation", 430, 570, {output_true: 32767, output_false: 0});
    addNode("lt-release-compare", "lt", "LT below release", 690, 570, {output_true: 32767, output_false: 0});
    addEdge("e-lt-press-axis", "axis-lt", "lt-press-compare", "in1");
    addEdge("e-lt-press-threshold", "lt-press-threshold", "lt-press-compare", "in2");
    addEdge("e-lt-release-axis", "axis-lt", "lt-release-compare", "in1");
    addEdge("e-lt-release-threshold", "lt-release-threshold", "lt-release-compare", "in2");

    addNode("lt-active-case", "case", "LT activation case", 430, 720, {
        input_default: 32767,
        negate_condition: "false"
    });
    addNode("lt-inactive-case", "case", "LT release case", 690, 720, {
        input_default: "0",
        negate_condition: "false"
    });
    addEdge("e-lt-active-condition", "lt-press-compare", "lt-active-case", "cond1");
    addEdge("e-lt-inactive-condition", "lt-release-compare", "lt-inactive-case", "cond1");

    addNode("lt-hysteresis", "switch", "LT with hysteresis", 560, 900, {
        output_sticky: "true",
        output_default: "0"
    });
    addEdge("e-lt-active-switch", "lt-active-case", "lt-hysteresis", "in1");
    addEdge("e-lt-inactive-switch", "lt-inactive-case", "lt-hysteresis", "in1");

    for (const [axis, label, x] of [["yaw", "Yaw", 120], ["roll", "Roll", 580], ["pitch", "Pitch", 1040]]) {
        addNode(`gate-${axis}`, "if", `${label} enabled by LT`, x, 1080, {
            right_default: "0",
            negate_condition: "false"
        });
        addEdge(`e-${axis}-condition`, "lt-hysteresis", `gate-${axis}`, "cond1");
        addEdge(`e-${axis}-axis`, `axis-${axis}`, `gate-${axis}`, "in1");
    }

    addNode("ch1", "channel", "CH1 · Roll", 470, 1320, {number: 1});
    addNode("ch2", "channel", "CH2 · Pitch", 690, 1320, {number: 2});
    addNode("ch3", "channel", "CH3 · Throttle", 910, 1320, {number: 3});
    addNode("ch4", "channel", "CH4 · Yaw", 1130, 1320, {number: 4});
    addNode("ch5", "channel", "CH5 · Arm / AUX1", 1350, 1320, {number: 5});
    addEdge("e-ch1", "gate-roll", "ch1");
    addEdge("e-ch2", "gate-pitch", "ch2");
    addEdge("e-ch3", "axis-throttle", "ch3");
    addEdge("e-ch4", "gate-yaw", "ch4");
    addEdge("e-ch5", "button-arm", "ch5");

    addNode("tx", "tx", "BetaFPV Micro TX", 800, 1700, {
        name: settings.transmitterName || "BetaFPV Micro TX 1W",
        port: settings.serialPort
    });
    for (const channel of ["ch1", "ch2", "ch3", "ch4", "ch5"]) {
        addEdge(`e-${channel}-tx`, channel, "tx");
    }

    return {
        nodes,
        edges,
        viewport: {x: 0, y: 0, zoom: 0.45},
        metadata: {
            key: InputsConfigKey,
            details: {title: "Xbox Mode 2 quadcopter setup"}
        }
    };
}

export default function QuadSetupPage({onOpenConfig}) {
    const [gamepads, setGamepads] = useState([]);
    const [transmitters, setTransmitters] = useState([]);
    const [gamepadId, setGamepadId] = useState("");
    const [gamepadName, setGamepadName] = useState("Xbox One Elite");
    const [serialPort, setSerialPort] = useState("COM5");
    const [transmitterName, setTransmitterName] = useState("BetaFPV Micro TX 1W");
    const [error, setError] = useState("");
    const [settings, setSettings] = useState({
        yawAxis: 0, throttleAxis: 1, ltAxis: 2, rollAxis: 3, pitchAxis: 4,
        armButton: 0,
        yawDeadzone: 2500, rollDeadzone: 2500, pitchDeadzone: 2500,
        ltPressThreshold: 4000, ltReleaseThreshold: -4000,
        yawInvert: false, rollInvert: false, pitchInvert: false, throttleInvert: true, ltInvert: false
    });

    const refreshDevices = useCallback(async () => {
        setError("");
        try {
            const [pads, txs] = await Promise.all([getGamepads(), getTransmitters()]);
            setGamepads(pads || []);
            setTransmitters(txs || []);
            if (pads?.length && (!gamepadId || !pads.some(p => p.getId() === gamepadId))) {
                setGamepadId(pads[0].getId());
                setGamepadName(pads[0].getName());
            }
            if (txs?.length && serialPort === "COM5") {
                setSerialPort(txs[0].getPort());
                setTransmitterName(txs[0].getName() || "BetaFPV Micro TX 1W");
            }
        } catch (ex) {
            setError(`Impossibile leggere i dispositivi dal programma: ${ex.message}`);
        }
    }, [gamepadId, serialPort]);

    useEffect(() => { refreshDevices(); }, []);

    const update = (key, value) => setSettings(current => ({...current, [key]: value}));
    const updateNumber = key => event => {
        const value = Number(event.target.value);
        update(key, Number.isFinite(value) ? value : 0);
    };
    const updateAxis = key => event => update(key, Number(event.target.value));

    const selectedGamepad = useMemo(() => gamepads.find(p => p.getId() === gamepadId), [gamepads, gamepadId]);

    const applyPreset = () => {
        setError("");
        const validationError = validateSettings(settings);
        if (validationError) {
            setError(validationError);
            return;
        }
        if (!gamepadId.trim()) {
            setError("Seleziona il controller Xbox oppure inserisci il suo identificativo nella pagina Gamepads.");
            return;
        }
        if (!serialPort.trim()) {
            setError("Inserisci la porta seriale del modulo trasmettitore.");
            return;
        }
        const graph = makeGraph({
            ...settings, gamepadId, gamepadName, serialPort, transmitterName
        });
        if (!window.confirm("Questa operazione sostituirà la configurazione Inputs Config salvata in questo browser. Continuare?")) {
            return;
        }
        try {
            storageSet(InputsConfigKey, JSON.stringify(graph));
            onOpenConfig();
        } catch (ex) {
            showError(`Impossibile applicare la configurazione: ${ex.message}`);
        }
    };

    const downloadPreset = () => {
        setError("");
        const validationError = validateSettings(settings);
        if (validationError) {
            setError(validationError);
            return;
        }
        if (!gamepadId.trim() || !serialPort.trim()) {
            setError("Seleziona un controller e inserisci la porta seriale del modulo trasmettitore prima di esportare la configurazione.");
            return;
        }
        const graph = makeGraph({...settings, gamepadId, gamepadName, serialPort, transmitterName});
        const blob = new Blob([JSON.stringify(graph, null, 2)], {type: "application/json"});
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "xbox-one-elite-quad-mode2.json";
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
    };

    const axisField = (label, key) => (
        <TextField select size="small" label={label} value={settings[key]} onChange={updateAxis(key)} fullWidth>
            {AXIS_OPTIONS.map(option => <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>)}
        </TextField>
    );
    const numberField = (label, key, min = 0, max = 32767) => (
        <TextField size="small" type="number" label={label} value={settings[key]}
                   onChange={updateNumber(key)} inputProps={{min, max, step: 1}} fullWidth/>
    );
    const invertField = (label, key) => (
        <FormControlLabel control={<Checkbox checked={settings[key]} onChange={e => update(key, e.target.checked)}/>} label={label}/>
    );

    return (
        <Stack spacing={2} sx={{pb: 4}}>
            <Alert severity="info">
                Procedura guidata per il quadricottero X. Genera la configurazione usando il grafo già presente nel programma:
                non aggiunge filtri software né un ulteriore ciclo di elaborazione agli stick. In caso di disconnessione del controller,
                gli assi assumono valori sicuri e il canale ARM viene disattivato.
            </Alert>
            {error && <Alert severity="error">{error}</Alert>}

            <Card variant="outlined" sx={{p: 2}}>
                <Stack spacing={2}>
                    <Typography variant="h6">Dispositivi</Typography>
                    <Button variant="outlined" onClick={refreshDevices}>Aggiorna dispositivi</Button>
                    <TextField select label="Controller" size="small" value={gamepadId}
                               onChange={e => {
                                   setGamepadId(e.target.value);
                                   const pad = gamepads.find(p => p.getId() === e.target.value);
                                   if (pad) setGamepadName(pad.getName());
                               }} fullWidth>
                        {gamepads.length === 0 && <MenuItem value="" disabled>Nessun controller rilevato</MenuItem>}
                        {gamepads.map(p => <MenuItem key={p.getId()} value={p.getId()}>{p.getName()}</MenuItem>)}
                    </TextField>
                    {!gamepads.length && <Typography variant="body2" color="text.secondary">
                        Nessun controller rilevato. Avvia il backend e collega il controller; poi aggiorna i dispositivi.
                    </Typography>}
                    <TextField label="Porta seriale del BetaFPV TX" size="small" value={serialPort}
                               onChange={e => setSerialPort(e.target.value)} fullWidth/>
                    {transmitters.length > 0 && <TextField select label="Porta rilevata" size="small" value={serialPort}
                               onChange={e => {
                                   setSerialPort(e.target.value);
                                   const tx = transmitters.find(t => t.getPort() === e.target.value);
                                   if (tx) setTransmitterName(tx.getName() || "BetaFPV Micro TX 1W");
                               }} fullWidth>
                        {transmitters.map(t => <MenuItem key={t.getPort()} value={t.getPort()}>{t.getPort()} {t.getName() || ""}</MenuItem>)}
                    </TextField>}
                    <Typography variant="caption" color="text.secondary">
                        Controller selezionato: {selectedGamepad?.getName() || (gamepadId || "nessuno")}. Verifica che la porta sia quella del modulo TX e che USB-CRSF sia realmente attivo.
                    </Typography>
                </Stack>
            </Card>

            <Card variant="outlined" sx={{p: 2}}>
                <Stack spacing={2}>
                    <Typography variant="h6">Mappatura Mode 2</Typography>
                    <Typography variant="body2" color="text.secondary">Impostazioni iniziali basate sugli assi che hai identificato. Puoi cambiarle qui.</Typography>
                    <Box sx={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:2}}>
                        {axisField("Roll", "rollAxis")}
                        {axisField("Pitch", "pitchAxis")}
                        {axisField("Throttle", "throttleAxis")}
                        {axisField("Yaw", "yawAxis")}
                        {axisField("LT · abilitazione", "ltAxis")}
                    </Box>
                    <TextField select label="Pulsante ARM (tenere premuto)" size="small" value={settings.armButton}
                               onChange={e => update("armButton", Number(e.target.value))} fullWidth>
                        {BUTTON_OPTIONS.map(option => <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>)}
                    </TextField>
                    <Typography variant="body2" color="text.secondary">
                        CH5 / AUX1: il pulsante selezionato attiva ARM solo mentre è tenuto premuto. L'indice 0 corrisponde normalmente al pulsante A, ma verificalo nella pagina Gamepads.
                    </Typography>
                    <Typography variant="subtitle2">Deadzone degli stick</Typography>
                    <Box sx={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:2}}>
                        {numberField("Roll", "rollDeadzone")}
                        {numberField("Pitch", "pitchDeadzone")}
                        {numberField("Yaw", "yawDeadzone")}
                    </Box>
                    <Box sx={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:2}}>
                        {numberField("Attivazione LT", "ltPressThreshold", -32768, 32767)}
                        {numberField("Rilascio LT", "ltReleaseThreshold", -32768, 32767)}
                    </Box>
                    <Typography variant="subtitle2">Inversione assi</Typography>
                    <Box sx={{display:"flex",flexWrap:"wrap",gap:1}}>
                        {invertField("Inverti Roll", "rollInvert")}
                        {invertField("Inverti Pitch", "pitchInvert")}
                        {invertField("Inverti Throttle", "throttleInvert")}
                        {invertField("Inverti Yaw", "yawInvert")}
                        {invertField("Inverti LT", "ltInvert")}
                    </Box>
                </Stack>
            </Card>

            <Alert severity="warning">
                Il grilletto LT usa due soglie distinte: una per attivare e una per disattivare. Questo introduce isteresi senza aggiungere un filtro o un ciclo di elaborazione esterno. Verifica i valori reali del grilletto e mantieni la soglia di attivazione maggiore di quella di rilascio, dopo aver controllato la polarità.
            </Alert>
            <Stack direction={{xs:"column",sm:"row"}} spacing={1}>
                <Button variant="contained" startIcon={<TuneIcon/>} onClick={applyPreset} fullWidth>
                    Applica configurazione e apri il grafo
                </Button>
                <Button variant="outlined" onClick={downloadPreset} disabled={!gamepadId.trim()} fullWidth>
                    Scarica configurazione JSON
                </Button>
            </Stack>
            <Typography variant="caption" color="text.secondary">
                L'applicazione sostituisce la configurazione Inputs Config salvata nel browser. Per sicurezza, salva prima un'eventuale configurazione esistente dal menu del grafo.
            </Typography>
        </Stack>
    );
}
