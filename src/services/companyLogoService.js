// services/companyLogoService.js - Servicio para obtener logos de empresas
// Migrado de Clearbit (discontinuado dic 2025) a logo.dev + logostream.dev

class CompanyLogoService {
  constructor() {
    this.logoCache = new Map();
    this.pendingRequests = new Map();

    // Mapeo simbolo a dominio para logo.dev
    this.symbolToDomain = {
      // ETFs & Índices
      'SPY': 'ssga.com',
      'QQQ': 'invesco.com',
      'DIA': 'ssga.com',
      'IWM': 'ishares.com',
      'VTI': 'vanguard.com',
      'VOO': 'vanguard.com',
      'VGK': 'vanguard.com',
      'ARKK': 'ark-invest.com',
      'GLD': 'spdrgoldshares.com',
      'SLV': 'ishares.com',
      'TLT': 'ishares.com',
      'IBIT': 'ishares.com',
      'ETHA': 'ishares.com',
      'EWZ': 'ishares.com',
      'EWJ': 'ishares.com',
      'FXI': 'ishares.com',
      'EWY': 'ishares.com',
      'EWC': 'ishares.com',
      'INDA': 'ishares.com',
      'ARGT': 'globalxetfs.com',
      'SH': 'proshares.com',
      'PSQ': 'proshares.com',
      'TQQQ': 'proshares.com',
      'SQQQ': 'proshares.com',
      'XLF': 'sectorspdrs.com',
      'XLE': 'sectorspdrs.com',
      'XLK': 'sectorspdrs.com',
      'XLV': 'sectorspdrs.com',
      'XLI': 'sectorspdrs.com',
      'XLP': 'sectorspdrs.com',
      'XLY': 'sectorspdrs.com',
      'XLU': 'sectorspdrs.com',
      'XLC': 'sectorspdrs.com',
      'XLB': 'sectorspdrs.com',
      'XLRE': 'sectorspdrs.com',
      'SMH': 'vaneck.com',
      'GDX': 'vaneck.com',
      'CIBR': 'ftportfolios.com',
      'MAGS': 'roundhillinvestments.com',
      // Big Tech & Semis US
      'AAPL': 'apple.com',
      'GOOGL': 'google.com',
      'GOOG': 'google.com',
      'MSFT': 'microsoft.com',
      'AMZN': 'amazon.com',
      'TSLA': 'tesla.com',
      'META': 'meta.com',
      'FB': 'meta.com',
      'NFLX': 'netflix.com',
      'NVDA': 'nvidia.com',
      'AVGO': 'broadcom.com',
      'TSM': 'tsmc.com',
      'MU': 'micron.com',
      'ASML': 'asml.com',
      'ARM': 'arm.com',
      'QCOM': 'qualcomm.com',
      'TXN': 'ti.com',
      'LRCX': 'lamresearch.com',
      'AMAT': 'appliedmaterials.com',
      'KLAC': 'kla.com',
      'MRVL': 'marvell.com',
      'ANET': 'arista.com',
      'VRT': 'vertiv.com',
      'NBIS': 'nebius.com',
      'CRWV': 'coreweave.com',
      'IREN': 'iren.com',
      'MSTR': 'strategy.com',
      'HUT': 'hut8.com',
      'RIOT': 'riotplatforms.com',
      'MARA': 'mara.com',
      'CLSK': 'cleanspark.com',
      'LLY': 'lilly.com',
      'COST': 'costco.com',
      'BRK.B': 'berkshirehathaway.com',
      'BRK-B': 'berkshirehathaway.com',
      'CAT': 'caterpillar.com',
      'GE': 'geaerospace.com',
      'LMT': 'lockheedmartin.com',
      'RTX': 'rtx.com',
      'VIST': 'vistaenergy.com',
      'GLOB': 'globant.com',
      // Finanzas US
      'JPM': 'jpmorganchase.com',
      'BAC': 'bankofamerica.com',
      'WFC': 'wellsfargo.com',
      'GS': 'goldmansachs.com',
      'MS': 'morganstanley.com',
      'V': 'visa.com',
      'MA': 'mastercard.com',
      'PYPL': 'paypal.com',
      'SQ': 'squareup.com',
      // Otros US
      'BABA': 'alibaba.com',
      'JNJ': 'jnj.com',
      'WMT': 'walmart.com',
      'PG': 'pg.com',
      'UNH': 'unitedhealthgroup.com',
      'HD': 'homedepot.com',
      'DIS': 'disney.com',
      'ADBE': 'adobe.com',
      'CRM': 'salesforce.com',
      'ORCL': 'oracle.com',
      'NKE': 'nike.com',
      'INTC': 'intel.com',
      'AMD': 'amd.com',
      'UBER': 'uber.com',
      'SPOT': 'spotify.com',
      'SNAP': 'snap.com',
      'SHOP': 'shopify.com',
      'ROKU': 'roku.com',
      'PINS': 'pinterest.com',
      'COIN': 'coinbase.com',
      'HOOD': 'robinhood.com',
      'PLTR': 'palantir.com',
      'SOFI': 'sofi.com',
      'RIVN': 'rivian.com',
      'DDOG': 'datadoghq.com',
      'NET': 'cloudflare.com',
      'SNOW': 'snowflake.com',
      'ZM': 'zoom.us',
      'TWLO': 'twilio.com',
      'OKTA': 'okta.com',
      'MDB': 'mongodb.com',
      'CRWD': 'crowdstrike.com',
      'PANW': 'paloaltonetworks.com',
      'HUBS': 'hubspot.com',
      'ABNB': 'airbnb.com',
      'LYFT': 'lyft.com',
      'DASH': 'doordash.com',
      'MELI': 'mercadolibre.com',
      // Empresas argentinas (NYSE ADRs)
      'YPF': 'ypf.com',
      'YPFD': 'ypf.com',
      'GGAL': 'grupogalicia.com',
      'BMA': 'macro.com.ar',
      'TEO': 'telecom.com.ar',
      'TX': 'ternium.com',
      'PAM': 'pampaenergia.com',
      'PAMP': 'pampaenergia.com',
      'SUPV': 'supervielle.com.ar',
      'CEPU': 'centralpuerto.com',
      'LOMA': 'lomanegra.com',
      'IRCP': 'irsa.com.ar',
      // Empresas argentinas BYMA
      'GGAL.BA': 'grupogalicia.com',
      'YPF.BA': 'ypf.com',
      'PAMP.BA': 'pampaenergia.com',
      'ALUA.BA': 'aluar.com.ar',
      'TRAN.BA': 'transener.com.ar',
      'EDN.BA': 'edenor.com.ar',
      'TXAR.BA': 'ternium.com',
      'MIRG.BA': 'mirgor.com.ar',
      'LOMA.BA': 'lomanegra.com',
      'BYMA.BA': 'byma.com.ar',
      // Brasil
      'VALE': 'vale.com',
      'ITUB': 'itau.com.br',
      'ABEV': 'ambev.com.br',
      'BBD': 'bb.com.br',
      'PBR': 'petrobras.com.br',
      'NU': 'nu.com.br',
      // China
      'JD': 'jd.com',
      'BILI': 'bilibili.com',
      'NIO': 'nio.com',
      'XPEV': 'xiaopeng.com',
      'PDD': 'pdd.com',
    };
  }

  _buildCandidateUrls(symbol) {
    const upper = symbol.toUpperCase();
    const baseSymbol = upper.split('.')[0];
    const adrAlias = {
      YPFD: 'YPF',
      PAMP: 'PAM',
      TGSU2: 'TGS',
      TECO2: 'TEO',
      CRES: 'CRESY',
      IRSA: 'IRS',
    }[baseSymbol];
    const urls = [];

    // financialmodelingprep CDN - publico, rapido y con CORS (*)
    if (adrAlias) {
      urls.push('https://financialmodelingprep.com/image-stock/' + adrAlias + '.png');
    }
    urls.push('https://financialmodelingprep.com/image-stock/' + upper + '.png');
    if (baseSymbol !== upper) {
      urls.push('https://financialmodelingprep.com/image-stock/' + baseSymbol + '.png');
    }

    return [...new Set(urls)];
  }

  _validateImageUrl(url) {
    return new Promise((resolve) => {
      const img = new Image();
      const timer = setTimeout(() => {
        img.src = '';
        resolve(false);
      }, 4000);

      img.onload = () => {
        clearTimeout(timer);
        // Rechazar pixeles placeholder 1x1
        resolve(img.naturalWidth > 1 && img.naturalHeight > 1);
      };

      img.onerror = () => {
        clearTimeout(timer);
        resolve(false);
      };

      img.src = url;
    });
  }

  getCachedLogo(symbol) {
    if (!symbol) return undefined;
    const upper = String(symbol).trim().toUpperCase();
    return this.logoCache.has(upper) ? this.logoCache.get(upper) : undefined;
  }

  async getCompanyLogo(symbol) {
    if (!symbol) return null;
    const upper = String(symbol).trim().toUpperCase();

    if (this.logoCache.has(upper)) {
      return this.logoCache.get(upper);
    }

    if (this.pendingRequests.has(upper)) {
      return this.pendingRequests.get(upper);
    }

    const promise = (async () => {
      try {
        const candidates = this._buildCandidateUrls(upper);

        for (const url of candidates) {
          const valid = await this._validateImageUrl(url);
          if (valid) {
            this.logoCache.set(upper, url);
            return url;
          }
        }

        this.logoCache.set(upper, null);
        return null;
      } catch (err) {
        console.warn('[LogoService] Error obteniendo logo para ' + symbol + ':', err);
        this.logoCache.set(upper, null);
        return null;
      } finally {
        this.pendingRequests.delete(upper);
      }
    })();

    this.pendingRequests.set(upper, promise);
    return promise;
  }

  clearCache() {
    this.logoCache.clear();
  }

  getCacheStats() {
    return {
      size: this.logoCache.size,
      entries: Array.from(this.logoCache.entries()),
    };
  }
}

const companyLogoService = new CompanyLogoService();
export default companyLogoService;
