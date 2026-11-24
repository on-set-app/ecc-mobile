// The project has react-dom (web) but not @types/react-dom. The direction
// hook tests render with react-dom/server in node; this is the one function
// they use.
declare module 'react-dom/server' {
  export function renderToStaticMarkup(element: import('react').ReactNode): string;
}
