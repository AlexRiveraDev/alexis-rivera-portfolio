export type SiteConfig = {
  name: string;
  shortName: string;
  email: string;
  phoneLabel: string;
  websiteUrl: string;
  linkedinUrl: string | null;
  whatsappNumber: string;
  robotImage: string;
};

export const siteConfig: SiteConfig = {
  name: 'Alexis Rivera',
  shortName: 'alexis rivera.',
  email: 'alexisriverasoftdev@gmail.com',
  phoneLabel: '473 163 3091',
  websiteUrl: 'https://alex-rivera.com',
  linkedinUrl: 'https://www.linkedin.com/in/alex-rivera-webdev/',
  whatsappNumber: '524731633091',
  robotImage: '/images/robot-alexis.webp',
};

export const whatsappUrl = `https://wa.me/${siteConfig.whatsappNumber}`;
export const telephoneUrl = `tel:+${siteConfig.whatsappNumber}`;
export const websiteDomain = new URL(siteConfig.websiteUrl).hostname;
