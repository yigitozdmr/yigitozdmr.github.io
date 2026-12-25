/** Risk levels of WiFi Security Lab, from best to unrated. */
export const riskColors = { low: '#4fe0a4', improvable: '#c9e265', high: '#ff9a3d', critical: '#ff5a4a', unrated: '#a9bcc4' } as const;
export type Risk = keyof typeof riskColors;
