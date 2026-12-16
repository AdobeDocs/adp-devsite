import { parseDate } from './changelog_constants.js';

// Function to find matching archive group for a release
export function findMatchingArchiveGroup(releaseItem, archiveGroupsList) {
  if (!archiveGroupsList || !Array.isArray(archiveGroupsList) || archiveGroupsList.length === 0) {
    return null;
  }

  const { year: parsedYearString } = parseDate(releaseItem.date);
  const releaseYear = parsedYearString ? parseInt(parsedYearString, 10) : (releaseItem.date ? parseInt(String(releaseItem.date).slice(0, 4), 10) : null);

  for (let i = 0; i < archiveGroupsList.length; i += 1) {
    const groupDef = archiveGroupsList[i];
    const applies = groupDef?.applies_to;
    if (!applies) continue;

    if (applies.before_year && releaseYear !== null && !isNaN(releaseYear)) {
      if (releaseYear < parseInt(applies.before_year, 10)) {
        return groupDef;
      }
    }
  }

  return null;
}

// Lightweight YAML parser supporting mappings, lists, scalar blocks, flow arrays, and comments
function parseYaml(yamlText) {
  if (!yamlText || typeof yamlText !== 'string') return null;

  const rawLines = yamlText.split(/\r?\n/);
  let currentLineIndex = 0;

  function getStructuralLineInfo(rawLine) {
    let inSingleQuote = false;
    let inDoubleQuote = false;
    let commentIndex = -1;

    for (let charIndex = 0; charIndex < rawLine.length; charIndex += 1) {
      const currentChar = rawLine[charIndex];
      if (currentChar === "'" && !inDoubleQuote) {
        inSingleQuote = !inSingleQuote;
      } else if (currentChar === '"' && !inSingleQuote) {
        let backslashCount = 0;
        for (let b = charIndex - 1; b >= 0 && rawLine[b] === '\\'; b -= 1) {
          backslashCount += 1;
        }
        if (backslashCount % 2 === 0) {
          inDoubleQuote = !inDoubleQuote;
        }
      } else if (currentChar === '#' && !inSingleQuote && !inDoubleQuote && (charIndex === 0 || /\s/.test(rawLine[charIndex - 1]))) {
        commentIndex = charIndex;
        break;
      }
    }

    const lineWithoutComment = commentIndex >= 0 ? rawLine.slice(0, commentIndex) : rawLine;
    const trimmed = lineWithoutComment.trim();
    if (trimmed.length === 0) return null;

    return {
      indent: lineWithoutComment.search(/\S/),
      content: trimmed,
      raw: lineWithoutComment,
    };
  }

  function peekStructuralLine() {
    while (currentLineIndex < rawLines.length) {
      const info = getStructuralLineInfo(rawLines[currentLineIndex]);
      if (info) return info;
      currentLineIndex += 1;
    }
    return null;
  }

  function parseValue(rawValueString) {
    if (rawValueString === undefined || rawValueString === null) return null;
    const trimmedValue = rawValueString.trim();
    if (trimmedValue === '') return null;

    // Flow array: [item1, item2]
    if (trimmedValue.startsWith('[') && trimmedValue.endsWith(']')) {
      const arrayContent = trimmedValue.slice(1, -1).trim();
      if (!arrayContent) return [];
      const arrayItems = [];
      let currentItemString = '';
      let insideSingleQuotes = false;
      let insideDoubleQuotes = false;
      for (let charIndex = 0; charIndex < arrayContent.length; charIndex += 1) {
        const char = arrayContent[charIndex];
        if (char === "'" && !insideDoubleQuotes) insideSingleQuotes = !insideSingleQuotes;
        else if (char === '"' && !insideSingleQuotes) insideDoubleQuotes = !insideDoubleQuotes;
        else if (char === ',' && !insideSingleQuotes && !insideDoubleQuotes) {
          arrayItems.push(parseValue(currentItemString));
          currentItemString = '';
          continue;
        }
        currentItemString += char;
      }
      if (currentItemString.trim()) arrayItems.push(parseValue(currentItemString));
      return arrayItems;
    }

    // Quoted string
    if ((trimmedValue.startsWith('"') && trimmedValue.endsWith('"')) || (trimmedValue.startsWith("'") && trimmedValue.endsWith("'"))) {
      return trimmedValue.slice(1, -1).replace(/\\"/g, '"').replace(/\\'/g, "'").replace(/\\n/g, '\n').replace(/\\\\/g, '\\');
    }

    // Boolean
    if (trimmedValue.toLowerCase() === 'true') return true;
    if (trimmedValue.toLowerCase() === 'false') return false;
    if (trimmedValue.toLowerCase() === 'null' || trimmedValue === '~') return null;

    // Number
    if (/^-?\d+(\.\d+)?$/.test(trimmedValue)) return Number(trimmedValue);

    return trimmedValue;
  }

  function readBlockScalar(valStr, minIndent) {
    const headerMatch = valStr.match(/^([|>])(?:([+-])(\d+)?|(\d+)([+-])?)?$/);
    const style = headerMatch ? headerMatch[1] : '|';
    const chomp = headerMatch ? (headerMatch[2] || headerMatch[5] || '') : '';
    const explicitIndent = headerMatch && (headerMatch[3] || headerMatch[4])
      ? parseInt(headerMatch[3] || headerMatch[4], 10)
      : null;
    const isFolded = style === '>';

    let blockIndent = explicitIndent !== null ? minIndent + explicitIndent : -1;
    if (blockIndent === -1) {
      let scanIndex = currentLineIndex;
      while (scanIndex < rawLines.length) {
        const candidate = rawLines[scanIndex];
        if (candidate.trim().length === 0) {
          scanIndex += 1;
          continue;
        }
        const candidateIndent = candidate.search(/\S/);
        if (candidateIndent > minIndent) {
          blockIndent = candidateIndent;
        }
        break;
      }
    }

    if (blockIndent === -1) {
      return '';
    }

    const collected = [];
    while (currentLineIndex < rawLines.length) {
      const rawLine = rawLines[currentLineIndex];
      if (rawLine.trim().length === 0) {
        collected.push({
          isBlank: true,
          text: rawLine.length > blockIndent ? rawLine.slice(blockIndent) : '',
        });
        currentLineIndex += 1;
      } else {
        const lineIndent = rawLine.search(/\S/);
        if (lineIndent >= blockIndent) {
          collected.push({
            isBlank: false,
            text: rawLine.slice(blockIndent),
          });
          currentLineIndex += 1;
        } else {
          break;
        }
      }
    }

    if (chomp !== '+') {
      while (collected.length > 0 && collected[collected.length - 1].isBlank) {
        collected.pop();
      }
    }

    if (!isFolded) {
      return collected.map((entry) => entry.text).join('\n');
    }

    let foldedOutput = '';
    let currentParagraph = [];
    let pendingBlankCount = 0;

    const flushParagraph = () => {
      if (currentParagraph.length === 0) return;
      const joined = currentParagraph.join(' ');
      if (foldedOutput === '') {
        foldedOutput = joined;
      } else {
        foldedOutput += `${'\n'.repeat(pendingBlankCount + 1)}${joined}`;
      }
      currentParagraph = [];
      pendingBlankCount = 0;
    };

    collected.forEach((entry) => {
      if (entry.isBlank) {
        flushParagraph();
        pendingBlankCount += 1;
      } else {
        currentParagraph.push(entry.text);
      }
    });
    flushParagraph();

    return foldedOutput;
  }

  function readProperty(valStr, minIndent) {
    if (/^[|>](?:[+-]\d*|\d+[+-]?)?$/.test(valStr)) {
      return readBlockScalar(valStr, minIndent);
    }
    if (valStr) return parseValue(valStr);
    const nextLine = peekStructuralLine();
    if (nextLine && nextLine.indent > minIndent) {
      return parseBlock(nextLine.indent);
    }
    return null;
  }

  function parseBlock(minimumIndent) {
    const currentLine = peekStructuralLine();
    if (!currentLine || currentLine.indent < minimumIndent) return null;

    const isListItem = currentLine.content.startsWith('- ') || currentLine.content === '-';

    if (isListItem) {
      const listItems = [];
      const listIndentLevel = currentLine.indent;
      let line = peekStructuralLine();

      while (
        line
        && line.indent === listIndentLevel
        && (line.content.startsWith('- ') || line.content === '-')
      ) {
        currentLineIndex += 1;
        const itemContent = line.content.slice(1).trim();

        if (!itemContent) {
          const nestedLine = peekStructuralLine();
          if (nestedLine && nestedLine.indent > listIndentLevel) {
            listItems.push(parseBlock(nestedLine.indent));
          } else {
            listItems.push(null);
          }
        } else if (itemContent.includes(':')) {
          const colonIndex = itemContent.indexOf(':');
          const itemKey = parseValue(itemContent.slice(0, colonIndex));
          const listItemObject = {};
          listItemObject[itemKey] = readProperty(itemContent.slice(colonIndex + 1).trim(), listIndentLevel);

          let nextPropertyLine = peekStructuralLine();
          while (
            nextPropertyLine
            && nextPropertyLine.indent > listIndentLevel
            && !nextPropertyLine.content.startsWith('- ')
          ) {
            const nextColonIndex = nextPropertyLine.content.indexOf(':');
            currentLineIndex += 1;
            if (nextColonIndex !== -1) {
              const propertyKey = parseValue(nextPropertyLine.content.slice(0, nextColonIndex));
              listItemObject[propertyKey] = readProperty(
                nextPropertyLine.content.slice(nextColonIndex + 1).trim(),
                nextPropertyLine.indent,
              );
            }
            nextPropertyLine = peekStructuralLine();
          }

          listItems.push(listItemObject);
        } else {
          listItems.push(parseValue(itemContent));
        }
        line = peekStructuralLine();
      }
      return listItems;
    }

    const mappingObject = {};
    const mappingIndentLevel = currentLine.indent;
    let line = peekStructuralLine();

    while (line && line.indent === mappingIndentLevel && !line.content.startsWith('- ')) {
      const colonIndex = line.content.indexOf(':');
      currentLineIndex += 1;
      if (colonIndex !== -1) {
        const mapKey = parseValue(line.content.slice(0, colonIndex));
        const mapValueString = line.content.slice(colonIndex + 1).trim();
        mappingObject[mapKey] = readProperty(mapValueString, mappingIndentLevel);
      }
      line = peekStructuralLine();
    }
    return mappingObject;
  }

  return parseBlock(0);
}

// Function to fetch and parse a YAML or JSON resource from a given URL
export async function fetchAndParseResource(url) {
  if (!url) return null;
  try {
    const response = await fetch(url);
    if (!response.ok) {
      console.warn(`Failed to fetch resource from ${url}: status ${response.status}`);
      return null;
    }
    const text = await response.text();
    if (!text || !text.trim()) return null;

    const trimmed = text.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return JSON.parse(trimmed);
      } catch {
        // Fall back to YAML
      }
    }

    const yamlResult = parseYaml(text);
    if (yamlResult !== null && yamlResult !== undefined) {
      return yamlResult;
    }

    try {
      return JSON.parse(trimmed);
    } catch {
      return null;
    }
  } catch (error) {
    console.error(`Error fetching/parsing resource from ${url}:`, error);
    return null;
  }
}
