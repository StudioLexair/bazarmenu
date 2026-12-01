import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BazarImage } from './BazarImage';
describe('Bazar image resilience', () => {
  it('keeps alt text and dimensions when a merchant image fails', () => {
    render(<BazarImage src="https://invalid.example/photo.jpg" alt="Zapatos" width={200} height={160} />);
    const img = screen.getByAltText('Zapatos'); fireEvent.error(img);
    expect(img.getAttribute('src')).toMatch(/^data:image\/svg\+xml,/);
    expect(img).toHaveAttribute('width', '200');
  });
  it('tries a new image when the source changes', () => {
    const view = render(<BazarImage src="/old.jpg" alt="Producto" />);
    fireEvent.error(screen.getByAltText('Producto'));
    view.rerender(<BazarImage src="/new.jpg" alt="Producto" />);
    expect(screen.getByAltText('Producto')).toHaveAttribute('src', '/new.jpg');
  });
});
