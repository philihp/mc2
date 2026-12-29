// The color schemes of the site, each with a light and a dark palette. Pure
// data and functions: ink.js applies them to the page.
//
// The values come from the palette of each project:
//   selenized    https://github.com/jan-warchol/selenized
//   gruvbox      https://github.com/morhetz/gruvbox
//   everforest   https://github.com/sainnhe/everforest
//   flexoki      https://github.com/kepano/flexoki
//   rose-pine    https://github.com/rose-pine/palette
//   catppuccin   https://github.com/catppuccin/palette (Latte and Mocha)
//   tokyo-night  https://github.com/folke/tokyonight.nvim (Day and Night)
//   nord         https://github.com/nordtheme/nord (it has no light version:
//                this one is made from its colors)
//   modus        https://github.com/protesilaos/modus-themes
//   edencom      https://github.com/philihp/edencom-link
// The schemes have no color for a marked row. mark is 25% of the yellow of the
// scheme on its page color, and done is 20% of its green.
import { always, find, map, propEq, zipObj } from 'ramda'

const NAMES = ['page', 'text', 'muted', 'line', 'urgent', 'ok', 'gate', 'mark', 'done']

// The colors of one palette, in the order of NAMES → { ink, mark, done }. The
// dot of a system has the color of the muted text.
const palette = (...colors) => {
  const { mark, done, ...ink } = zipObj(NAMES, colors)
  return { ink: { ...ink, dot: ink.muted }, mark, done }
}

export const DEFAULT_SCHEME = 'default'
export const DEFAULT_MODE = 'auto'

// prettier-ignore
export const SCHEMES = [
  {
    // The look of 1999: page and text are the system colors of the browser.
    id: DEFAULT_SCHEME,
    name: 'Default',
    light: palette('Canvas', 'CanvasText', '#808080', '#0000ff', '#ff0000', '#008000', '#c0c0c0', '#ffff99', '#ccffcc'),
    dark: palette('Canvas', 'CanvasText', '#808080', '#6699ff', '#ff6666', '#33cc33', '#404040', '#555500', '#003300'),
  },
  {
    id: 'selenized',
    name: 'Selenized',
    light: palette('#fbf3db', '#3a4d53', '#53676d', '#0072d4', '#d2212d', '#489100', '#d5cdb6', '#e8d9a4', '#d7dfaf'),
    dark: palette('#103c48', '#cad8d9', '#adbcbc', '#4695f7', '#fa5750', '#75b938', '#2d5b69', '#435a41', '#245545'),
  },
  {
    id: 'gruvbox',
    name: 'Gruvbox',
    light: palette('#fbf1c7', '#3c3836', '#7c6f64', '#076678', '#9d0006', '#79740e', '#d5c4a1', '#ead29a', '#e1d8a2'),
    dark: palette('#282828', '#ebdbb2', '#a89984', '#83a598', '#fb4934', '#b8bb26', '#504945', '#5d4d2a', '#454528'),
  },
  {
    id: 'everforest',
    name: 'Everforest',
    light: palette('#fdf6e3', '#5c6a72', '#829181', '#3a94c5', '#f85552', '#8da101', '#e6e2cc', '#f6e1aa', '#e7e5b6'),
    dark: palette('#2d353b', '#d3c6aa', '#9da9a0', '#7fbbb3', '#e67e80', '#a7c080', '#475258', '#59574c', '#455149'),
  },
  {
    id: 'flexoki',
    name: 'Flexoki',
    light: palette('#fffcf0', '#100f0f', '#6f6e69', '#205ea6', '#af3029', '#66800b', '#dad8ce', '#ebdeb4', '#e0e3c2'),
    dark: palette('#100f0f', '#cecdc3', '#878580', '#4385be', '#d14d41', '#879a39', '#343331', '#403411', '#282b17'),
  },
  {
    id: 'rose-pine',
    name: 'Rosé Pine',
    light: palette('#faf4ed', '#575279', '#797593', '#907aa9', '#b4637a', '#286983', '#dfdad9', '#f6debf', '#d0d8d8'),
    dark: palette('#191724', '#e0def4', '#908caa', '#c4a7e7', '#eb6f92', '#9ccfd8', '#403d52', '#504239', '#333c48'),
  },
  {
    id: 'catppuccin',
    name: 'Catppuccin',
    light: palette('#eff1f5', '#4c4f69', '#6c6f85', '#1e66f5', '#d20f39', '#40a02b', '#bcc0cc', '#ebd8bf', '#cce1cd'),
    dark: palette('#1e1e2e', '#cdd6f4', '#a6adc8', '#89b4fa', '#f38ba8', '#a6e3a1', '#45475a', '#554f4e', '#394545'),
  },
  {
    id: 'tokyo-night',
    name: 'Tokyo Night',
    light: palette('#e1e2e7', '#3760bf', '#6172b0', '#2e7de9', '#f52a65', '#587539', '#a8aecb', '#ccc5bd', '#c6ccc4'),
    dark: palette('#1a1b26', '#c0caf5', '#737aa2', '#7aa2f7', '#f7768e', '#9ece6a', '#3b4261', '#4c4037', '#343f34'),
  },
  {
    id: 'nord',
    name: 'Nord',
    light: palette('#eceff4', '#2e3440', '#4c566a', '#5e81ac', '#bf616a', '#a3be8c', '#d8dee9', '#ece6da', '#dde5df'),
    dark: palette('#2e3440', '#d8dee9', '#616e88', '#88c0d0', '#bf616a', '#a3be8c', '#4c566a', '#5d5a53', '#45504f'),
  },
  {
    id: 'modus',
    name: 'Modus',
    light: palette('#ffffff', '#000000', '#595959', '#0031a9', '#a60000', '#006800', '#c4c4c4', '#fcf3bf', '#cce1cc'),
    dark: palette('#000000', '#ffffff', '#989898', '#2fafff', '#ff5f59', '#44bc44', '#535353', '#342f00', '#0e260e'),
  },
  {
    id: 'edencom',
    name: 'Edencom',
    light: palette('#f4f4f5', '#17181a', '#54585f', '#5b4fc4', '#b32c33', '#177a44', '#c2c2c9', '#dacfbd', '#c8dcd2'),
    dark: palette('#17181a', '#f4f4f5', '#9a9da5', '#a996f0', '#f0555c', '#3ecf7e', '#34353b', '#4a3f24', '#1f3d2e'),
  },
]

export const MODES = [
  { id: DEFAULT_MODE, name: 'auto (system setting)' },
  { id: 'light', name: 'light' },
  { id: 'dark', name: 'dark' },
]

// An unknown id (a scheme that a later build removed) gives the default.
const byId = (list) => (id) => find(propEq(id, 'id'), list) ?? list[0]
export const schemeById = byId(SCHEMES)
export const modeById = byId(MODES)

// (mode, the system is dark) → the page is dark. Only auto asks the system.
export const darkOf = (mode, systemDark) =>
  ({ light: false, dark: true })[modeById(mode).id] ?? systemDark

export const paletteOf = (scheme, dark) => schemeById(scheme)[dark ? 'dark' : 'light']

// The color attributes of <body>, as a page of 1999 has them. The default
// scheme has none: the browser gives the colors.
const BODY = { bgcolor: 'page', text: 'text', link: 'line', vlink: 'line', alink: 'urgent' }
export const bodyColors = (scheme, dark) => {
  const { id } = schemeById(scheme)
  const { ink } = paletteOf(id, dark)
  return map(id === DEFAULT_SCHEME ? always(null) : (name) => ink[name], BODY)
}
