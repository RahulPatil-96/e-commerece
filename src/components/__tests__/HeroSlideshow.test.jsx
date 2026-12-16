import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HeroSlideshow from '../HeroSlideshow';

const SAMPLE_SLIDES = [
  {
    id: 's1',
    badge: 'Slide One Badge',
    subtitle: 'Retail Feature',
    title: 'Retail Hero Headline',
    description: 'Retail description copy',
    ctaLabel: 'Shop Retail',
    ctaLink: '/shop',
    mediaType: 'image',
    mediaUrl: 'https://example.com/1.jpg',
    audience: 'retail',
    active: true,
  },
  {
    id: 's2',
    badge: 'Slide Two Badge',
    subtitle: 'All Users',
    title: 'Shared Hero Headline',
    description: 'Shared description copy',
    ctaLabel: 'Explore',
    ctaLink: '/shop',
    mediaType: 'image',
    mediaUrl: 'https://example.com/2.jpg',
    audience: 'all',
    active: true,
  },
  {
    id: 's3',
    badge: 'Wholesale Badge',
    subtitle: 'Bulk Orders',
    title: 'Wholesale Hero Headline',
    description: 'Wholesale description copy',
    ctaLabel: 'Bulk Catalog',
    ctaLink: '/shop',
    mediaType: 'image',
    mediaUrl: 'https://example.com/3.jpg',
    audience: 'wholesale',
    active: true,
  },
  {
    id: 's4',
    title: 'Hidden Slide',
    mediaUrl: 'https://example.com/4.jpg',
    audience: 'all',
    active: false,
  },
];

describe('HeroSlideshow', () => {
  it('filters out inactive and wholesale-only slides in retail mode and navigates slides', () => {
    render(
      <MemoryRouter>
        <HeroSlideshow slides={SAMPLE_SLIDES} mode="retail" />
      </MemoryRouter>
    );

    expect(screen.getByText('Retail Hero Headline')).toBeInTheDocument();
    expect(screen.getByText('01 / 02')).toBeInTheDocument();
    expect(screen.queryByText('Wholesale Hero Headline')).not.toBeInTheDocument();
    expect(screen.queryByText('Hidden Slide')).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Next banner slide'));
    expect(screen.getByText('Shared Hero Headline')).toBeInTheDocument();
    expect(screen.getByText('02 / 02')).toBeInTheDocument();
  });

  it('filters out retail-only slides in wholesale mode', () => {
    render(
      <MemoryRouter>
        <HeroSlideshow slides={SAMPLE_SLIDES} mode="wholesale" />
      </MemoryRouter>
    );

    expect(screen.getByText('Shared Hero Headline')).toBeInTheDocument();
    expect(screen.getByText('01 / 02')).toBeInTheDocument();
    expect(screen.queryByText('Retail Hero Headline')).not.toBeInTheDocument();
  });

  it('toggles pause and play state', () => {
    render(
      <MemoryRouter>
        <HeroSlideshow slides={SAMPLE_SLIDES} mode="retail" />
      </MemoryRouter>
    );

    const pauseBtn = screen.getByLabelText('Pause slideshow');
    fireEvent.click(pauseBtn);
    expect(screen.getByLabelText('Play slideshow')).toBeInTheDocument();
  });

  it('renders video element when slide is video mediaType or video URL', () => {
    const videoSlide = [
      {
        id: 'v1',
        title: 'Studio Film Banner',
        mediaType: 'video',
        mediaUrl: 'https://ik.imagekit.io/demo/banner.mp4',
        audience: 'all',
        active: true,
      },
    ];

    const { container } = render(
      <MemoryRouter>
        <HeroSlideshow slides={videoSlide} mode="retail" />
      </MemoryRouter>
    );

    const videoEl = container.querySelector('video');
    expect(videoEl).toBeTruthy();
    expect(videoEl?.getAttribute('src')).toBe('https://ik.imagekit.io/demo/banner.mp4');
  });
});
