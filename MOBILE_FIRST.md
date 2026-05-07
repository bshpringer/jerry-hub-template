# Jerry Hub: Mobile-First Standards

This project is used on mobile devices 99% of the time. All future development must adhere to these standards.

## 📱 Priority 1: Mobile UI/UX
- **Touch Targets:** All interactive elements (buttons, toggles, drag handles) must be large enough for finger taps (minimum 44x44px where possible).
- **No Hover Reliance:** Do not rely on hover states for critical information or actions.
- **Shortcuts:** Avoid "Shift+Enter" or other keyboard-only shortcuts. Assume a virtual keyboard.
- **Form Inputs:** Use `GrowingTextarea` for task titles and notes to prevent the user from losing sight of what they are typing.

## 🫵 Drag and Drop (DND)
- **Sensors:** Use `PointerSensor` (with distance constraint) and `TouchSensor` (with ~200ms delay).
- **Feedback:** Use a clear `DragOverlay` to show exactly what is being moved.
- **Smoothness:** Prioritize smooth transitions and avoid visual "jumps" during state updates.

## 📐 Layout
- **Containers:** Keep `max-width` at 800px but design for 375px (standard mobile width).
- **Navigation:** Maintain the bottom navigation bar for easy one-handed use.
