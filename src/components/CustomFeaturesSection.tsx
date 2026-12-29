import { ArrowUpRight, Layers } from 'lucide-react';
import type { DownloadFeatureItem } from '../types/admin';
import type { Language } from '../types/downloader';
import { isSafeHttpUrl } from '../services/siteConfigService';

interface CustomFeaturesSectionProps {
  features: DownloadFeatureItem[];
  lang: Language;
  hidden?: boolean;
}

export function CustomFeaturesSection({ features, lang, hidden = false }: CustomFeaturesSectionProps) {
  if (hidden) return null;
  const activeFeatures = features.filter((f) => f.enabled && isSafeHttpUrl(f.url));
  if (activeFeatures.length === 0) return null;

  return (
    <section id="more-tools" className="mt-12">
      <div>
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-rose-600 dark:text-rose-400" />
          <h2 className="text-lg font-bold text-slate-950 dark:text-white">
            {lang === 'km' ? 'មុខងារទាញយកបន្ថែម' : 'More Download Features'}
          </h2>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {lang === 'km'
            ? 'មុខងារដែលបានបើកនៅទីនេះ នឹងភ្ជាប់ដោយស្វ័យប្រវត្តិទៅកាន់ប្រអប់ Paste Link ខាងលើ។'
            : 'Enabled features here automatically sync with the main link paste box above.'}
        </p>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {activeFeatures.map((feature) => (
          <div
            key={feature.id}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
          >
            <div>
              {feature.category && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {feature.category}
                </p>
              )}
              <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                {feature.title}
              </h3>
              {feature.description && (
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {feature.description}
                </p>
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
              <a
                href={feature.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-600 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-rose-600 dark:hover:text-white"
              >
                <span>{feature.buttonLabel || (lang === 'km' ? 'បើកប្រើ' : 'Open')}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
