import { ResponsiveGrid } from '../oda/responsive-grid';

export default { title: 'ODA/Layout/Responsive grid' };

export const TwoColumnCards = {
  render: () => (
    <ResponsiveGrid>
      {['Service A', 'Service B', 'Service C'].map((name) => (
        <article key={name} className="rounded-md border bg-surface p-4">
          {name}
        </article>
      ))}
    </ResponsiveGrid>
  ),
};

export const SemanticList = {
  render: () => (
    <ResponsiveGrid as="ul" aria-label="Available services">
      {['Service A', 'Service B'].map((name) => (
        <li key={name}>{name}</li>
      ))}
    </ResponsiveGrid>
  ),
};
