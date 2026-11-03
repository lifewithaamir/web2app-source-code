/**
 * Semantic design tokens for the mobile app.
 *
 * These tokens mirror the naming conventions used in web artifacts (index.css)
 * so that multi-artifact projects share a cohesive visual identity.
 *
 * Replace the placeholder values below with values that match the project's
 * brand. If a sibling web artifact exists, read its index.css and convert the
 * HSL values to hex so both artifacts use the same palette.
 *
 * To add dark mode, add a `dark` key with the same token names.
 * The useColors() hook will automatically pick it up.
 */

const colors = {
  light: {
    // Legacy aliases (kept for backward compatibility)
    text: '#1f2c42',
    tint: '#1b77da',

    // Core surfaces
    background: '#f9f7f0',
    foreground: '#1f2c42',

    // Cards / elevated surfaces
    card: '#ffffff',
    cardForeground: '#1f2c42',

    // Primary action color (buttons, links, active states)
    primary: '#1b77da',
    primaryForeground: '#ffffff',

    // Secondary / less-emphasis interactive surfaces
    secondary: '#dcedf4',
    secondaryForeground: '#15558f',

    // Muted / subdued elements (dividers, timestamps, placeholders)
    muted: '#eeeae2',
    mutedForeground: '#66768f',

    // Accent highlights (badges, selected items, focus rings)
    accent: '#f7ae50',
    accentForeground: '#1f2c42',

    // Destructive actions (delete, error states)
    destructive: '#d43535',
    destructiveForeground: '#ffffff',

    // Borders and input outlines
    border: '#d2dbe5',
    input: '#d2dbe5',
  },

  // Border radius (in px). Sync from the sibling web artifact's --radius
  // CSS variable. This value applies to cards, buttons, inputs, and modals.
  radius: 16,
};

export default colors;
