# Quinn visual orb

A working visual brain and orb for Quinn. It breathes, works, talks, and shows when Quinn needs you.

This preview is not connected to live QuinnOS. The states you tap are simulated so the orb can be seen and tried without Home Assistant.

## Run

```bash
npm install
npm run dev
```

Open the local address Vite prints. Use the state buttons, drag the orb to turn it, and send a short line to watch Quinn talk.

## States

| State | Motion | Color |
| --- | --- | --- |
| Idle | Slow breathe | Cyan and violet |
| Working | Swirl and faster sparks | Mint and cyan |
| Talking | Pulse | Violet and cyan |
| Needs Josh | Alert glow | Red and amber |

Styles: Brain, Reactor, Aurora, Halo.
