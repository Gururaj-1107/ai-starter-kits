export const genres = ['AI Tools', 'Education', 'Data & Reporting', 'Commerce', 'Operations', 'Team Tools', 'Events & Community', 'Developer Tools'];
export const audiences = ['Students', 'Hackathons', 'Independent Developers', 'Small Teams'];
export const shareableFilters = { genre: genres, audience: audiences };
export function catalogLinkFilters(params: URLSearchParams) {
  return Object.fromEntries(Object.entries(shareableFilters).flatMap(([key, options]) => {
    const value = params.get(key);
    return value && options.includes(value) ? [[key, value]] : [];
  }));
}
