import { loadProfiles } from '../profiles/loader.js';
import { detect } from '../profiles/detect.js';
export function discover(config,env=process.env,{checkPresence=true}={}) {
  const overrides=config.sources??null;
  const profiles=overrides===null?loadProfiles():[];
  return detect(profiles,{home:config.home,project:config.project,configDir:config.configDir,env,overrides,checkPresence});
}
