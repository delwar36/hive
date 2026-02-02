import os
import shutil
from pathlib import Path
from typing import Optional

from framework.builder.workflow import GraphBuilder
from framework.ui.generator import UIGenerator

def export_complete_agent(
    builder: GraphBuilder, 
    export_path: Path | str, 
    generate_ui: bool = True,
    agent_title: Optional[str] = None
):
    """
    Export an agent from a GraphBuilder and optionally generate its UI.
    
    This is the high-level framework entry point for finalized agents.
    """
    export_path = Path(export_path)
    export_path.mkdir(parents=True, exist_ok=True)
    
    # 1. Export the core agent logic
    # The GraphBuilder exports a single file usually, but we want 
    # a package structure like our manual example.
    
    # For now, let's just use the GraphBuilder's export logic to create agent.py
    # and we can expand this to create a full package.
    agent_file = export_path / "agent.py"
    builder.export_to_file(agent_file)
    
    # Mark the session as exported
    builder.session.phase = "exported"
    
    # 2. Generate UI if requested
    if generate_ui:
        agent_name = export_path.name
        ui_gen = UIGenerator()
        ui_gen.generate(export_path, agent_name, agent_title)
        
    print(f"Agent '{builder.session.name}' exported successfully to {export_path}")
