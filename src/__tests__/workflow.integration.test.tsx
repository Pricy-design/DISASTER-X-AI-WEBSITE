import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import App from '../App';
import { GeoreferencingPanel } from '../components/GeoreferencingPanel';
import { SAMPLE_MISSIONS } from '../data/sampleMissions';
import { GroundControlPoint } from '../types/disaster';

describe('DISASTER-X AI end-to-end workflows', () => {
  it('navigates from Landing Page to Command Dashboard and filters assessments', async () => {
    render(<App />);

    expect(screen.getAllByText('DISASTER-X AI').length).toBeGreaterThan(0);
    const startBtns = screen.getAllByRole('button', { name: /Start Assessment/i });
    fireEvent.click(startBtns[0]);

    const heading = await screen.findByRole('heading', {
      name: /Disaster Assessment Dashboard/i,
    });
    expect(heading).toBeInTheDocument();

    // Filter by Critical severity
    const criticalBtn = screen.getByRole('button', { name: 'Critical' });
    fireEvent.click(criticalBtn);

    const historySection = screen.getByRole('region', { name: /Recent assessment history/i });
    expect(within(historySection).getByText('Harbor Commercial District B2')).toBeInTheDocument();
    expect(within(historySection).queryByText('Bayou Crossing Sector A4')).not.toBeInTheDocument();
  });

  it('validates invalid file uploads in Drone Media AI and shows accessible error alert', async () => {
    render(<App />);
    const mediaNavBtn = screen.getAllByRole('button', { name: /Media AI/i })[0];
    fireEvent.click(mediaNavBtn);

    await screen.findByRole('heading', { name: /Drone & Satellite Media Analysis/i });
    expect(screen.getByText('Selected Detection Inspector')).toBeInTheDocument();
    expect(screen.getByText('Annotated Image Preview')).toBeInTheDocument();

    const fileInput = document.getElementById('drone-media-file-input') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    const badFile = new File(['<html></html>'], 'bad.html', { type: 'text/html' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Unsupported file type/i);
  });

  it('switches to Before / After comparison, toggles layout modes, and validates uploads', async () => {
    render(<App />);
    fireEvent.click(screen.getAllByRole('button', { name: /Start Assessment/i })[0]);
    await screen.findByRole('heading', { name: /Disaster Assessment Dashboard/i });

    fireEvent.click(screen.getByRole('button', { name: /Before \/ After/i }));
    await screen.findByRole('heading', {
      name: /Before & After Disaster Imagery Comparison/i,
    });

    const sideBySideBtn = screen.getByRole('button', { name: /Side by Side/i });
    fireEvent.click(sideBySideBtn);
    expect(sideBySideBtn).toHaveAttribute('aria-pressed', 'true');

    const beforeInput = document.getElementById('custom-before-image-input') as HTMLInputElement;
    const invalidVideo = new File(['video'], 'clip.mp4', { type: 'video/mp4' });
    fireEvent.change(beforeInput, { target: { files: [invalidVideo] } });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/JPG, PNG, or WebP/i);
  });

  it('runs the 5-agent collaborative planner and navigates to Report Generation', async () => {
    render(<App />);
    const plannerNavBtn = screen.getAllByRole('button', { name: /Response Plan/i })[0];
    fireEvent.click(plannerNavBtn);

    await screen.findByRole('heading', { name: /Agentic AI Response Planner/i });

    expect(screen.getAllByText('Image Analysis Agent').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Damage Assessment Agent').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Geospatial Analysis Agent').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Resource Planning Agent').length).toBeGreaterThan(0);
    expect(
      screen.getAllByText('Emergency Response Recommendation Agent').length
    ).toBeGreaterThan(0);

    const runBtn = screen.getByRole('button', { name: /Run Collaborative Agent Plan/i });
    fireEvent.click(runBtn);

    await waitFor(
      () => {
        expect(screen.getByRole('button', { name: /Run Collaborative Agent Plan/i })).not.toBeDisabled();
      },
      { timeout: 3000 }
    );

    // Navigate to Reports & Export and verify CSV/GeoJSON tabs work
    fireEvent.click(screen.getByRole('button', { name: /Reports & Export/i }));
    await screen.findByRole('heading', { name: /Report Generation & Data Export/i });

    const csvTab = screen.getByRole('tab', { name: 'CSV Payload' });
    fireEvent.click(csvTab);
    expect(screen.getByText(/detection_id,mission_id/i)).toBeInTheDocument();

    const geoTab = screen.getByRole('tab', { name: 'GeoJSON Payload' });
    fireEvent.click(geoTab);
    expect(screen.getByText(/"FeatureCollection"/i)).toBeInTheDocument();
  });

  it('shows Unmeasured when no reference coordinates exist and computes error when added', () => {
    function Harness() {
      const [gcps, setGcps] = useState<GroundControlPoint[]>([]);
      return (
        <GeoreferencingPanel
          activeMission={SAMPLE_MISSIONS[0]}
          gcpList={gcps}
          onAddGcp={(g) => setGcps((prev) => [g, ...prev])}
        />
      );
    }

    render(<Harness />);
    expect(screen.getByText(/Unmeasured \(No Reference Coordinates\)/i)).toBeInTheDocument();
    expect(screen.queryByText(/Within.*10m Target/i)).not.toBeInTheDocument();

    const submitBtn = screen.getByRole('button', { name: /Measure Positional Error/i });
    fireEvent.click(submitBtn);

    expect(screen.getByText(/Field Benchmark Point/i)).toBeInTheDocument();
    expect(screen.queryByText(/Unmeasured \(No Reference Coordinates\)/i)).not.toBeInTheDocument();
  });

  it('loads India NavIC demonstration corridor, verifies 10m target only after reference input, and plots on map', async () => {
    render(<App />);
    const navicNavBtn = screen.getAllByRole('button', { name: /NavIC GNSS/i })[0];
    fireEvent.click(navicNavBtn);

    await screen.findByRole('heading', {
      name: /NavIC Georeferencing & Receiver Telemetry/i,
    });

    // Initially disconnected and unmeasured without fabricated live signals
    expect(screen.getByText(/No Active Navigation Record/i)).toBeInTheDocument();
    expect(screen.getByText(/Unmeasured \(No Reference Coordinates\)/i)).toBeInTheDocument();

    // Load Wayanad India demonstration NMEA preset
    const wayanadBtn = screen.getByRole('button', { name: /Wayanad Landslide Corridor, Kerala/i });
    fireEvent.click(wayanadBtn);

    await waitFor(() => {
      expect(screen.getByText(/11\.466200°/)).toBeInTheDocument();
      expect(screen.getByText(/76\.133800°/)).toBeInTheDocument();
    });
    expect(screen.getByText(/IRNSS-02/)).toBeInTheDocument();

    // Compare against reference coordinates -> target status switches to Achieved
    const compareBtn = screen.getByRole('button', { name: /Compare Against Reference/i });
    fireEvent.click(compareBtn);

    await waitFor(() => {
      expect(screen.getAllByText(/✓ Achieved/i).length).toBeGreaterThan(0);
    });

    // Deploy India survey onto the Interactive Disaster Map
    const plotBtn = screen.getByRole('button', {
      name: /Plot India NavIC Survey on Disaster Map/i,
    });
    fireEvent.click(plotBtn);

    await screen.findByRole('heading', { name: /Interactive Disaster Map/i });
    expect(screen.getAllByText(/Wayanad Landslide Corridor, Kerala/i).length).toBeGreaterThan(0);
  });
});
