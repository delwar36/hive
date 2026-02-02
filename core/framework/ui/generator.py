import os
import shutil
from pathlib import Path
from typing import Optional

class UIGenerator:
    """
    Framework component to generate a chat UI for an agent.
    
    This uses templates defined in the framework to create a FastAPI server
    and a modern web frontend in the agent's export directory.
    """
    
    def __init__(self, templates_dir: Optional[Path] = None):
        if templates_dir:
            self.templates_dir = templates_dir
        else:
            # Default to framework templates
            self.templates_dir = Path(__file__).parent / "templates"
            
    def generate(self, agent_path: Path, agent_name: str, agent_title: Optional[str] = None):
        """
        Generate UI files for the specified agent.
        
        Args:
            agent_path: Path to the agent's directory (e.g., exports/my_agent)
            agent_name: Module name of the agent
            agent_title: Display title for the UI
        """
        agent_path = Path(agent_path)
        ui_dir = agent_path / "ui"
        static_dir = ui_dir / "static"
        
        ui_dir.mkdir(parents=True, exist_ok=True)
        static_dir.mkdir(parents=True, exist_ok=True)
        
        title = agent_title or agent_name.replace("_", " ").title()
        logo_char = title[0].upper()
        
        # 1. Generate server.py
        server_tmpl = (self.templates_dir / "server.py.tmpl").read_text()
        server_content = server_tmpl.replace("{{ agent_name }}", agent_name)
        server_content = server_content.replace("{{ agent_title }}", title)
        (ui_dir / "server.py").write_text(server_content)
        
        # 2. Generate run_ui.sh
        run_ui_tmpl = (self.templates_dir / "run_ui.sh.tmpl").read_text()
        run_ui_content = run_ui_tmpl.replace("{{ agent_name }}", agent_name)
        run_ui_content = run_ui_content.replace("{{ agent_title }}", title)
        run_ui_path = agent_path / "run_ui.sh"
        run_ui_path.write_text(run_ui_content)
        run_ui_path.chmod(0o755) # Make executable
        
        # 3. Generate static/index.html
        html_tmpl = (self.templates_dir / "static" / "index.html.tmpl").read_text()
        html_content = html_tmpl.replace("{{ agent_name }}", agent_name)
        html_content = html_content.replace("{{ agent_title }}", title)
        html_content = html_content.replace("{{ logo_char }}", logo_char)
        (static_dir / "index.html").write_text(html_content)
        
        # 4. Copy static assets (CSS/JS)
        shutil.copy(self.templates_dir / "static" / "styles.css", static_dir / "styles.css")
        shutil.copy(self.templates_dir / "static" / "app.js", static_dir / "app.js")
        
        print(f"UI generated for {agent_name} at {ui_dir}")
        print(f"To run: {run_ui_path}")
