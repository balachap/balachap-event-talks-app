import re
import requests
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
namespaces = {'atom': 'http://www.w3.org/2005/Atom'}

def parse_entry_content(content_html, entry_id_prefix):
    """
    Parses the entry content HTML (which contains h3 headers and p/ul tags)
    and splits it into separate updates.
    """
    if not content_html:
        return []
    
    soup = BeautifulSoup(content_html, 'html.parser')
    updates = []
    
    current_type = "Update"
    current_chunks = []
    index = 0
    
    def add_current_update():
        nonlocal index
        if not current_chunks:
            return
        
        # Build the HTML content for this update
        html_content = ""
        for chunk in current_chunks:
            html_content += str(chunk)
            
        # Clean HTML content if needed or keep raw HTML
        # Extract text content
        text_content = BeautifulSoup(html_content, 'html.parser').get_text(separator=' ').strip()
        
        if text_content:
            updates.append({
                'id': f"{entry_id_prefix}_{index}",
                'type': current_type,
                'content': html_content.strip(),
                'text_content': text_content
            })
            index += 1

    # bs4 .contents includes text nodes and tag nodes
    for child in soup.contents:
        if child.name == 'h3':
            # Save the current update before starting a new one
            add_current_update()
            current_chunks = []
            current_type = child.get_text().strip()
        else:
            current_chunks.append(child)
            
    # Add the final update
    add_current_update()
    
    return updates

def fetch_and_parse_feed():
    try:
        response = requests.get(FEED_URL, timeout=15)
        response.raise_for_status()
        xml_content = response.content
    except Exception as e:
        # Fallback or error raising
        raise RuntimeError(f"Failed to fetch feed: {str(e)}")

    try:
        root = ET.fromstring(xml_content)
    except Exception as e:
        raise RuntimeError(f"Failed to parse XML: {str(e)}")

    entries = []
    for entry_el in root.findall('atom:entry', namespaces):
        title = entry_el.find('atom:title', namespaces)
        title_text = title.text if title is not None else "Unknown Date"
        
        updated_el = entry_el.find('atom:updated', namespaces)
        updated_text = updated_el.text if updated_el is not None else ""
        
        id_el = entry_el.find('atom:id', namespaces)
        id_text = id_el.text if id_el is not None else ""
        # Get identifier for anchor link
        entry_id_prefix = id_text.split('#')[-1] if '#' in id_text else re.sub(r'[^a-zA-Z0-9]', '_', title_text)
        
        link_el = entry_el.find('atom:link[@rel="alternate"]', namespaces)
        if link_el is None:
            link_el = entry_el.find('atom:link', namespaces)
        link_href = link_el.attrib.get('href', '') if link_el is not None else ''
        
        content_el = entry_el.find('atom:content', namespaces)
        content_html = content_el.text if content_el is not None else ""
        
        # Parse the content into individual updates
        parsed_updates = parse_entry_content(content_html, entry_id_prefix)
        
        for update in parsed_updates:
            # Combine entry details with individual update details
            entries.append({
                'id': update['id'],
                'date': title_text,
                'updated_timestamp': updated_text,
                'link': f"https://docs.cloud.google.com/bigquery/docs/release-notes#{entry_id_prefix}",
                'type': update['type'],
                'content': update['content'],
                'text_content': update['text_content']
            })
            
    return entries

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes')
def get_notes():
    try:
        notes = fetch_and_parse_feed()
        return jsonify({
            'success': True,
            'notes': notes,
            'count': len(notes)
        })
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

if __name__ == '__main__':
    app.run(debug=True, port=5001)
