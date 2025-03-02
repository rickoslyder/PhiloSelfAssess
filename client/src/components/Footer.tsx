import { Link } from "wouter";

export default function Footer() {
  return (
    <footer className="bg-neutral-800 text-neutral-300 py-8">
      <div className="container mx-auto px-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div>
            <h3 className="font-heading font-bold text-white mb-4">PhiloSelfAssess</h3>
            <p className="text-sm">A tool for philosophical self-discovery and reflection. Explore your own beliefs and learn about the rich history of philosophical thought.</p>
          </div>
          <div>
            <h4 className="font-heading font-bold text-white mb-4">Features</h4>
            <ul className="space-y-2 text-sm">
              <li><a href="#" className="hover:text-white transition-colors">Assessment Tool</a></li>
              <li><a href="#" className="hover:text-white transition-colors">Learning Resources</a></li>
              <li><a href="#" className="hover:text-white transition-colors">Glossary</a></li>
              <li><a href="#" className="hover:text-white transition-colors">Progress Tracking</a></li>
            </ul>
          </div>
          <div>
            <h4 className="font-heading font-bold text-white mb-4">Resources</h4>
            <ul className="space-y-2 text-sm">
              <li><a href="#" className="hover:text-white transition-colors">Philosophy Guide</a></li>
              <li><a href="#" className="hover:text-white transition-colors">Book Recommendations</a></li>
              <li><a href="#" className="hover:text-white transition-colors">Podcasts & Lectures</a></li>
              <li><a href="#" className="hover:text-white transition-colors">Philosophy Communities</a></li>
            </ul>
          </div>
          <div>
            <h4 className="font-heading font-bold text-white mb-4">Connect</h4>
            <ul className="space-y-2 text-sm">
              <li><a href="#" className="hover:text-white transition-colors">Contact Us</a></li>
              <li><a href="#" className="hover:text-white transition-colors">About the Project</a></li>
              <li><a href="#" className="hover:text-white transition-colors">Privacy Policy</a></li>
              <li><a href="#" className="hover:text-white transition-colors">Terms of Service</a></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-neutral-700 mt-8 pt-6 text-sm text-center">
          <p>&copy; {new Date().getFullYear()} PhiloSelfAssess. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
