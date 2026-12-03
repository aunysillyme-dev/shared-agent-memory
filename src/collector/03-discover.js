import { loadProfiles } from '../profiles/loader.js';
import { detect } from '../profiles/detect.js';
export function discover(config,env=process.env) {
  return detect(loadProfiles(),{home:config.home,project:config.project,configDir:config.configDir,env,overrides:config.sources});
}
