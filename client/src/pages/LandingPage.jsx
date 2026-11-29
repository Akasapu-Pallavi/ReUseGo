import { Link } from 'react-router-dom';
import recyclingPhoto from '../assets/recycling-sorting.jpg';
import communityPhoto from '../assets/sustainable-community.jpg';
import EcoIcon from '../components/EcoIcon';

const steps = [
  {
    title: 'Tell us what you have',
    description: 'Choose a waste category, share an estimated quantity, and request a pickup from your account.',
  },
  {
    title: 'Coordinate a collection',
    description: 'Collectors manage assigned pickups and keep you informed as the request moves forward.',
  },
  {
    title: 'Keep materials in use',
    description: 'Completed collections can be received and recorded by recycling centers for processing.',
  },
];

const categories = [
  { title: 'Plastic', detail: 'Bottles and packaging', icon: 'plastic', color: 'plastic' },
  { title: 'Paper', detail: 'Paper and cardboard', icon: 'paper', color: 'paper' },
  { title: 'Glass', detail: 'Bottles and jars', icon: 'glass', color: 'glass' },
  { title: 'Metal', detail: 'Cans and scrap metal', icon: 'metal', color: 'metal' },
  { title: 'E-waste', detail: 'Small electronic items', icon: 'device', color: 'ewaste' },
  { title: 'Organic', detail: 'Compostable materials', icon: 'organic', color: 'organic' },
];

const benefits = [
  {
    icon: 'pin',
    title: 'Local pickup coordination',
    description: 'Bring customers and collectors together around scheduled, location-aware pickup requests.',
  },
  {
    icon: 'chart',
    title: 'Clear status at every step',
    description: 'Follow requests through collection and see recorded weights and activity in your account.',
  },
  {
    icon: 'recycle',
    title: 'A connected recycling chain',
    description: 'Collectors, customers, and centers each have a role in moving recoverable material forward.',
  },
];

export default function LandingPage() {
  return (
    <main className="landing-page">
      <section className="landing-hero">
        <div className="landing-hero-inner">
          <div className="landing-hero-copy">
            <span className="landing-eyebrow">
              <EcoIcon name="leaf" className="h-4 w-4" />
              A smarter way to recycle
            </span>
            <h1 className="landing-title">
              Make recycling
              <br />
              part of your <em>everyday.</em>
            </h1>
            <p className="landing-description">
              ReUseGo connects households, collectors, and recycling centers to make recyclable
              pickups easier to request, manage, and track.
            </p>
            <div className="landing-cta-row">
              <Link to="/register" className="landing-cta landing-cta-primary">
                Start recycling
                <EcoIcon name="arrowRight" className="h-4 w-4" />
              </Link>
              <Link to="/login" className="landing-cta landing-cta-secondary">
                Sign in to your account
              </Link>
            </div>
            <div className="landing-trustline">
              <EcoIcon name="check" className="h-4 w-4" />
              For customers, collectors, and recycling partners
            </div>
          </div>

          <div className="landing-visual" aria-label="Reusable glass containers ready for sorting">
            <img className="landing-photo-main" src={recyclingPhoto} alt="Reusable glass jars sorted in a bag" />
            <div className="landing-visual-note">
              <span className="landing-proof-icon">
                <EcoIcon name="recycle" className="h-5 w-5" />
              </span>
              <div>
                <strong>Waste has a next step</strong>
                <span>Sort · collect · process</span>
              </div>
            </div>
            <div className="landing-photo-inset">
              <img src={communityPhoto} alt="Community members taking part in a recycling activity" />
            </div>
          </div>
        </div>
      </section>

      <section className="landing-proof" aria-label="ReUseGo platform benefits">
        <div className="landing-proof-item">
          <span className="landing-proof-icon"><EcoIcon name="users" className="h-5 w-5" /></span>
          <div><strong>One shared platform</strong><span>Customers, collectors, and centers</span></div>
        </div>
        <div className="landing-proof-item">
          <span className="landing-proof-icon"><EcoIcon name="truck" className="h-5 w-5" /></span>
          <div><strong>Pickup coordination</strong><span>Requests and collection status</span></div>
        </div>
        <div className="landing-proof-item">
          <span className="landing-proof-icon"><EcoIcon name="chart" className="h-5 w-5" /></span>
          <div><strong>Useful activity records</strong><span>Weights and recycling history</span></div>
        </div>
      </section>

      <section className="landing-section">
        <div className="landing-section-heading">
          <span className="eco-kicker">How it works</span>
          <h2>Small steps, a more useful recycling journey.</h2>
          <p>Every role has a clear part to play, from the first pickup request to center intake.</p>
        </div>
        <div className="landing-steps">
          {steps.map((step, index) => (
            <article key={step.title} className="landing-step">
              <span className="landing-step-number">0{index + 1}</span>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-categories">
        <div className="landing-section">
          <div className="landing-section-heading">
            <span className="eco-kicker">Materials we can help route</span>
            <h2>Sort by material. Give it a better next step.</h2>
            <p>Category availability depends on the configured service and the receiving center's accepted materials.</p>
          </div>
          <div className="landing-category-grid">
            {categories.map((category) => (
              <article key={category.title} className="landing-category">
                <span className={`category-icon ${category.color}`}>
                  <EcoIcon name={category.icon} className="h-6 w-6" />
                </span>
                <h3>{category.title}</h3>
                <p>{category.detail}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="landing-section">
        <div className="landing-section-heading">
          <span className="eco-kicker">Why ReUseGo</span>
          <h2>Designed around the real recycling workflow.</h2>
          <p>Practical tools help people coordinate recycling without losing sight of who does what.</p>
        </div>
        <div className="landing-features">
          {benefits.map((benefit) => (
            <article key={benefit.title} className="landing-feature">
              <span className="landing-feature-icon"><EcoIcon name={benefit.icon} className="h-5 w-5" /></span>
              <h3>{benefit.title}</h3>
              <p>{benefit.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-section" style={{ paddingTop: 0 }}>
        <div className="landing-final-cta">
          <div>
            <h2>Ready to make your next pickup count?</h2>
            <p>Create an account to request collections, manage work, or register your recycling center.</p>
          </div>
          <Link to="/register" className="landing-cta landing-cta-primary">
            Create an account
            <EcoIcon name="arrowRight" className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <footer className="landing-footer">
        <div className="landing-footer-inner">
          <Link to="/" className="brand-link">
            <span className="brand-mark"><EcoIcon name="recycle" className="h-6 w-6" /></span>
            <span className="brand-name">ReUseGo</span>
          </Link>
          <div className="landing-footer-links">
            <Link to="/how-it-works">How it works</Link>
            <Link to="/pricing">Pricing</Link>
            <Link to="/login">Sign in</Link>
            <Link to="/register">Create account</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
