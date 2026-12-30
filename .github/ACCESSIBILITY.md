# Accessibility

We want as many people as possible to sail and explore HMS Victory. This page describes what the viewer supports today, where it falls short and how to tell us about a barrier.

The viewer has not had an accessibility evaluation, and we make no claim of conformance with WCAG or any other standard. [WCAG 2.2](https://www.w3.org/TR/WCAG22/) level AA is the reference we use when changing menus, buttons and text.

## Report a barrier

[Open an accessibility report](https://github.com/rgilliammi/hms_victory/issues/new?template=accessibility.yml), or ask in [Discussions](https://github.com/rgilliammi/hms_victory/discussions). Tell us what you wanted to do and what got in the way. You do not need to describe a disability, name your assistive technology or attach a screenshot. Reports are public, so leave out anything you would rather keep private.

Volunteers maintain this project and cannot promise a response time. Barriers that stop someone from entering, leaving or controlling the viewer come first.

## Flashing light and motion

> [!WARNING]
> Firing the guns produces bright flashes in every renderer. Storm weather adds lightning. The flashes have not been tested against photosensitivity thresholds.

Turn on **Reduce motion** in your operating system before opening the viewer. The viewer then:

- removes the lightning flash in a storm
- stops the camera from circling the ship at startup
- removes walking bob, camera shake and water splashing over the lens on desktop
- keeps your view fixed to the deck while walking, so the deck stays steady and the horizon tilts instead

Reload the page after changing the setting. The sea and ship keep moving, and gun flashes remain. On desktop, **Go to → Photo mode** freezes the scene.

## What is supported

| Need | Support |
| --- | --- |
| Keyboard | Desktop panels use standard buttons, sliders and checkboxes with a visible focus outline. The wheel accepts arrow keys. Walking uses WASD. |
| Shortcut conflicts | **Letter shortcuts and WASD**, under Sound mix, turns off single-letter keys for speech input or screen reader commands. Keyboard walking is off as well while it is unticked. |
| Reaching a place without walking | **Go to** on desktop and the deck menu in the walkthrough jump straight to named locations. |
| Getting unstuck | **I'm stuck** returns you to clear planking. |
| Hearing | **Sound captions**, under Sound mix, show cannon fire with its direction, the bell and running tackle. Wind, sea and effects have separate volume sliders, and **Mute** silences everything. |
| Contrast and transparency | Panels become solid when the system asks for more contrast or less transparency. |
| Screen readers | Controls have text labels, and short status messages are announced. |
| Seated headset use | Snap turning, a seated start and hand or controller input are available. See the [WebXR controls](../README.md#webxr). |

## Known limitations

| Limitation | What you can do |
| --- | --- |
| The 3D scene has no text description, so a screen reader cannot convey the view. | **Ship → Explore labelled cutaway** on desktop names and describes parts of the ship. The [README gallery](../README.md#gallery) has described pictures. |
| Orbiting, zooming and looking around need a mouse, touch, gamepad or headset. | The **Go to** views and deck menu cover fixed viewpoints. |
| Captions cover only a few sounds. Wind, sea and hull sounds have none. | The speed, heading, wind and heel readouts show the sailing state. |
| Captions and shortcut choices reset when the page reloads. | Set them again after loading. |
| Scans of period books and charts have no full text alternative in the viewer. | The [source notes](../web/public/history/SOURCES.md) link to the originals. |
| The full desktop scene needs a powerful graphics device. | Use the [walkthrough](https://rgilliammi.github.io/hms_victory/?render=aboard) or [lightweight model](https://rgilliammi.github.io/hms_victory/?render=model). |

## Tested environments

Automated checks run in Chrome on Windows and Linux. They cover loading, navigation and controls, and do not include an accessibility scanner. The viewer has not been tested with screen readers, switch devices, voice control or screen magnifiers. Physical phones and headsets have had little testing. Reports from any of these are especially useful.

## Contributing accessible changes

For changes to controls, text, sound or motion:

- Reach and operate each control with the keyboard alone. Keep the focus outline visible.
- Give each control a text label and expose its state, as the existing buttons do.
- Honour reduced motion for new camera movement, flashes and particles.
- Give important sounds a caption, and do not rely on colour alone.
- Check the layout at 200% browser zoom and at phone width.
- Say in the pull request what you checked and what you could not.

These expectations apply equally to changes made with coding agents.

## Keeping this page current

The maintainers own this page. Update it in the same pull request when a change adds, removes or fixes something listed here. Suggest corrections through an issue or pull request.
